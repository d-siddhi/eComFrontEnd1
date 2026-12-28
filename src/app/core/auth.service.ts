import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, of, throwError, timer } from 'rxjs';
import { catchError, finalize, map, shareReplay, switchMap, tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { Permission } from './constants';
import { User } from './models';

interface Session { user: User; accessToken: string; }
const FLAG = 'haat.signedIn';

/**
 * The access token is kept in memory only. The refresh token is an HttpOnly cookie the browser
 * sends by itself, so scripts can never read it. The local flag only avoids a pointless request for visitors.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly userSubject = new BehaviorSubject<User | null>(null);
  readonly user$ = this.userSubject.asObservable();
  token: string | null = null;
  private refreshing?: Observable<User>;

  constructor(private http: HttpClient) {}

  get user(): User | null { return this.userSubject.value; }
  get isSignedIn(): boolean { return !!this.user; }

  /** True if this person holds at least one of the permissions. */
  can(...permissions: Permission[]): boolean { return permissions.some((p) => !!this.user?.permissions.includes(p)); }

  /** Where this person's work is. Shoppers start in the store. */
  get home(): string { return this.can('admin.access') ? '/admin' : this.can('deliveries.own') ? '/deliveries' : this.can('products.own') ? '/seller' : '/'; }

  /** Picks up roles that changed since sign-in, such as an approved shop. */
  reload(): Observable<unknown> {
    return this.http.get<{ data: User }>(`${environment.apiUrl}/users/me`).pipe(tap(({ data }) => this.update({ roles: data.roles, permissions: data.permissions, isEmailVerified: data.isEmailVerified })));
  }

  /** Restores the session when the page loads. Never fails, so the shop always opens. */
  restore(): Observable<unknown> {
    return localStorage.getItem(FLAG) ? this.refresh().pipe(catchError(() => of(null))) : of(null);
  }
  login(email: string, password: string): Observable<User> { return this.start('login', { email, password }); }
  register(body: object): Observable<User> { return this.start('register', body); }

  /** Shared by every request that finds its token expired, so only one refresh runs at a time. */
  refresh(): Observable<User> {
    if (!this.refreshing) {
      this.refreshing = this.start('refresh', {}).pipe(
        // Another tab may have just used the same cookie; by now the browser holds the new one.
        catchError((err) => (err.status === 401 ? timer(600).pipe(switchMap(() => this.start('refresh', {}))) : throwError(() => err))),
        catchError((err) => {
          if (err.status === 401 || err.status === 403) this.clear();
          return throwError(() => err);
        }),
        finalize(() => (this.refreshing = undefined)),
        shareReplay(1),
      );
    }
    return this.refreshing;
  }
  logout(everywhere = false): Observable<unknown> {
    return this.http.post(`${environment.apiUrl}/auth/${everywhere ? 'logout-all' : 'logout'}`, {}).pipe(tap(() => this.clear()));
  }
  update(changes: Partial<User>): void {
    if (this.user) this.userSubject.next({ ...this.user, ...changes });
  }
  clear(): void {
    this.token = null;
    localStorage.removeItem(FLAG);
    if (this.user) this.userSubject.next(null);
  }

  private start(action: string, body: object): Observable<User> {
    return this.http.post<{ data: Session }>(`${environment.apiUrl}/auth/${action}`, body, { withCredentials: true }).pipe(
      map(({ data }) => {
        this.token = data.accessToken;
        localStorage.setItem(FLAG, '1');
        // A silent refresh returns the same user; only announce real changes.
        if (JSON.stringify(data.user) !== JSON.stringify(this.user)) this.userSubject.next(data.user);
        return data.user;
      }),
    );
  }
}

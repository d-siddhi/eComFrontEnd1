import { HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { errorCode } from './api.service';
import { AuthService } from './auth.service';

/** Adds the access token to API calls and renews it once when it has expired. */
@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  constructor(private auth: AuthService, private router: Router) {}

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    if (!req.url.startsWith(`${environment.apiUrl}/`) || /\/auth\/(login|register|refresh)$/.test(req.url)) return next.handle(req);
    return next.handle(this.sign(req)).pipe(catchError((err: HttpErrorResponse) => {
      const expired = err.status === 401 && ['TOKEN_INVALID', 'SESSION_ENDED'].includes(errorCode(err));
      if (!expired) return throwError(() => err);
      return this.auth.refresh().pipe(
        // When the session is really over, retry as a visitor: public pages keep working.
        catchError((failure) => (this.auth.isSignedIn ? throwError(() => failure) : of(null))),
        switchMap(() => next.handle(this.sign(req))),
        catchError((failure) => {
          if (failure.status === 401 && !this.auth.isSignedIn) {
            this.router.navigate(['/auth/login'], { queryParams: { returnUrl: this.router.url, ended: 1 } });
          }
          return throwError(() => failure);
        }),
      );
    }));
  }
  private sign(req: HttpRequest<unknown>): HttpRequest<unknown> {
    return this.auth.token ? req.clone({ setHeaders: { Authorization: `Bearer ${this.auth.token}` } }) : req;
  }
}

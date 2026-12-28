import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';
import { catchError, distinctUntilChanged, finalize, map, shareReplay, switchMap, tap } from 'rxjs/operators';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { FeedbackService } from './feedback.service';
import { Cart, CartItem, Product, Variant } from './models';

interface WaitingItem { product: string; variant: string | null; quantity: number; }
interface Skipped { name: string; message: string; }
const KEY = 'haat.cart';

/**
 * One cart for the whole app. It lives on the server, which works out every price, and needs a signed-in person.
 * What a visitor tries to add waits in this browser until they sign in.
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  readonly cart$ = new BehaviorSubject<Cart | null>(null);
  readonly count$ = this.cart$.pipe(map((c) => c?.items.reduce((n, i) => n + i.quantity, 0) ?? 0));

  private merging?: Observable<Cart>;

  constructor(private api: ApiService, private auth: AuthService, private feedback: FeedbackService) {}

  /** Called once at start-up. */
  watchSession(): void {
    this.auth.user$.pipe(
      map((u) => u?.id ?? null), distinctUntilChanged(),
      tap((id) => { if (!id) this.cart$.next(null); }),
      switchMap((id) => (id ? this.load().pipe(catchError(() => of(null))) : of(null))),
    ).subscribe();
  }
  /** Needs a signed-in person; visitors have no cart. */
  load(): Observable<Cart> {
    return this.waiting().length ? this.mergeWaiting() : this.keep(this.api.get<Cart>('/cart'));
  }
  add(product: Product, variant: Variant | null, quantity: number): Observable<Cart> {
    return this.keep(this.api.post<Cart>('/cart/items', { product: product._id, variant: variant?._id ?? null, quantity }));
  }
  /** Remembers what a visitor chose, so it goes into their cart as soon as they sign in. */
  addAfterSignIn(product: Product, variant: Variant | null, quantity: number): void {
    const item = { product: product._id, variant: variant?._id ?? null, quantity };
    const others = this.waiting().filter((i) => i.product !== item.product || i.variant !== item.variant);
    localStorage.setItem(KEY, JSON.stringify([...others, item]));
  }
  setQuantity(item: CartItem, quantity: number): Observable<Cart> { return this.keep(this.api.patch<Cart>(`/cart/items/${item.itemId}`, { quantity })); }
  remove(item: CartItem): Observable<Cart> { return this.keep(this.api.delete<Cart>(`/cart/items/${item.itemId}`)); }
  /** Puts the items of a past order in the cart. True when at least one could be added. */
  buyAgain(orderId: string): Observable<boolean> {
    return this.api.post<Cart & { skipped: Skipped[]; added: number }>(`/orders/${orderId}/buy-again`).pipe(
      tap((c) => {
        this.cart$.next(c);
        c.skipped.forEach((s) => this.feedback.error(`${s.name} was not added: ${s.message}`));
      }),
      map((c) => c.added > 0),
    );
  }
  applyCoupon(code: string): Observable<Cart> { return this.keep(this.api.post<Cart>('/cart/coupon', { code })); }
  removeCoupon(): Observable<Cart> { return this.keep(this.api.delete<Cart>('/cart/coupon')); }
  keep(source: Observable<Cart>): Observable<Cart> { return source.pipe(tap((c) => this.cart$.next(c))); }

  /** Shared, so a page that opens right after sign-in waits for the merge instead of reading an empty cart. */
  private mergeWaiting(): Observable<Cart> {
    if (!this.merging) {
      const merge = this.api.post<Cart & { skipped: { message: string }[] }>('/cart/merge', { items: this.waiting() }).pipe(
        tap((c) => {
          localStorage.removeItem(KEY);
          if (c.skipped.length) this.feedback.error(`${c.skipped.length} item(s) could not be added to your cart: ${c.skipped[0].message}`);
          else this.feedback.ok('Your choice is in your cart', { label: 'View cart', url: '/cart' });
        }),
        catchError((err) => {
          if (err.status !== 400) return throwError(() => err);
          // The saved cart is unreadable to the server, so it must not block the account's own cart.
          localStorage.removeItem(KEY);
          return this.api.get<Cart>('/cart');
        }),
      );
      this.merging = this.keep(merge).pipe(finalize(() => (this.merging = undefined)), shareReplay(1));
    }
    return this.merging;
  }

  private waiting(): WaitingItem[] {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]');
      return Array.isArray(saved) ? saved : [];
    } catch { return []; }
  }
}

import { Component, NgModule, OnInit } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { ApiService, errorCode, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { CartService } from '../../core/cart.service';
import { FeedbackService } from '../../core/feedback.service';
import { Address, Checkout, Order } from '../../core/models';
import { SharedModule } from '../../shared/shared.module';

function newKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

@Component({
  template: `
    <div class="wrap page"><h1>Checkout</h1>
      <ng-container *ngIf="addresses; else wait">
        <div class="with-summary" *ngIf="!empty; else nothing">
          <div class="checkout-steps">
            <section><h2>Deliver to</h2>
              <ng-container *ngIf="!adding"><label class="option" *ngFor="let a of addresses" [class.on]="addressId === a._id"><input type="radio" name="address" [checked]="addressId === a._id" (change)="useAddress(a._id)" />
                <span><strong>{{ a.recipientName }}</strong> <em>{{ a.label | label }}</em><br />{{ a.line1 }}, <ng-container *ngIf="a.line2">{{ a.line2 }}, </ng-container>{{ a.city }}, {{ a.state }} {{ a.postalCode }}<br />{{ a.phone }}</span></label>
                <button type="button" class="btn" (click)="adding = true"><app-icon name="plus" [size]="16"></app-icon> Add an address</button></ng-container>
              <app-address-form *ngIf="adding" [cancellable]="addresses.length > 0" (saved)="added($event)" (cancelled)="adding = false"></app-address-form></section>
            <ng-container *ngIf="quote as q">
              <section><h2>Delivery method</h2>
                <p class="form-error" *ngIf="!q.deliveryAvailable">We do not deliver to this address yet. Please choose another.</p>
                <label class="option" *ngFor="let o of q.shippingOptions" [class.on]="methodId === o.id"><input type="radio" name="method" [checked]="methodId === o.id" (change)="methodId = o.id; refresh()" />
                  <span><strong>{{ o.name }}</strong><br />{{ o.minDays }} to {{ o.maxDays }} days<ng-container *ngIf="o.description">. {{ o.description }}</ng-container></span><b>{{ o.charge ? (o.charge | money: q.currency) : 'Free' }}</b></label></section>
              <section *ngIf="q.shippingMethod && q.totals.grandTotal > 0"><h2>Payment</h2>
                <label class="option" *ngIf="q.onlineAvailable" [class.on]="payment === 'online'"><input type="radio" name="payment" value="online" [(ngModel)]="payment" /><span><strong>Pay online</strong><br />You pay on the next page, after placing the order</span></label>
                <label class="option" [class.on]="payment === 'cod'" [class.off]="!q.codAvailable"><input type="radio" name="payment" value="cod" [(ngModel)]="payment" [disabled]="!q.codAvailable" /><span><strong>Cash on delivery</strong><br />{{ q.codAvailable ? 'Pay the courier when your order arrives' : 'Not available for this order or delivery method' }}</span></label>
                <p class="form-error" *ngIf="!canPay(q)">This order cannot be paid for with this delivery method. Please try another delivery method.</p></section>
              <section><h2>Extras</h2>
                <app-field label="Note for the store" [optional]="true"><textarea rows="2" maxlength="500" [(ngModel)]="note"></textarea></app-field>
                <label class="check"><input type="checkbox" [(ngModel)]="gift" /> This is a gift</label>
                <app-field *ngIf="gift" label="Gift message" [optional]="true"><textarea rows="2" maxlength="300" [(ngModel)]="giftMessage"></textarea></app-field></section>
            </ng-container>
          </div>
          <aside class="summary" [class.busy]="busy"><h2>Your order</h2>
            <ng-container *ngIf="quote as q; else pickAddress"><ul class="mini-lines"><li *ngFor="let i of q.items"><span>{{ i.quantity }} × {{ i.product?.name }}<small *ngIf="i.variant">{{ i.variant.attributes | options }}</small><small class="issue blocking" *ngFor="let x of i.issues">{{ x.message }}</small></span><b>{{ i.lineTotal | money: q.currency }}</b></li></ul>
              <app-totals [totals]="q.totals" [currency]="q.currency" [coupon]="q.coupon" [delivery]="!!q.shippingMethod"></app-totals>
              <p class="form-error" *ngIf="q.couponError">{{ q.couponError }}. <a routerLink="/cart">Change it in your cart</a></p>
              <p class="form-error" *ngIf="error" role="alert">{{ error }}</p>
              <button type="button" class="btn primary cta large" [disabled]="busy || !q.canCheckout || !canPay(q)" (click)="place()">{{ placing ? 'Placing order' : payment === 'online' && q.totals.grandTotal > 0 ? 'Place order and pay' : 'Place order' }}</button>
              <a class="btn" routerLink="/cart">Edit cart</a></ng-container>
            <ng-template #pickAddress><p>{{ error || (busy ? 'Working out your total' : 'Add a delivery address to see your total.') }}</p><button type="button" class="btn" *ngIf="error" (click)="refresh()">Try again</button></ng-template></aside>
        </div>
      </ng-container>
      <ng-template #nothing><app-empty icon="cart" title="There is nothing to check out" text="Your cart is empty. If you have just placed an order, you will find it under Orders."><a class="btn primary" routerLink="/orders">View orders</a></app-empty></ng-template>
      <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template></div>`,
})
export class CheckoutComponent implements OnInit {
  addresses?: Address[];
  addressId = '';
  adding = false;
  methodId = '';
  payment = 'online';
  note = '';
  gift = false;
  giftMessage = '';
  quote?: Checkout;
  empty = false;
  busy = false;
  placing = false;
  error = '';
  // Repeated clicks and retries send the same key, so the server creates at most one order.
  private readonly key = newKey();
  private latest = 0;
  constructor(private api: ApiService, private auth: AuthService, private cart: CartService, private router: Router, private feedback: FeedbackService) {}

  ngOnInit(): void { this.load(); }
  load(): void {
    this.error = '';
    this.cart.load().subscribe({
      next: (c) => {
        this.empty = !c.items.length;
        this.api.get<Address[]>('/users/me/addresses').subscribe({
          next: (a) => { this.addresses = a; this.adding = !a.length; if (a.length && !this.empty) this.useAddress(a[0]._id); },
          error: (e) => (this.error = errorMessage(e)),
        });
      },
      error: (e) => (this.error = errorMessage(e)),
    });
  }
  added(a: Address): void { this.adding = false; this.addresses = [a, ...this.addresses!]; this.useAddress(a._id); }
  useAddress(id: string): void { this.addressId = id; this.refresh(); }
  /** Prices, stock, coupon and delivery are all worked out again by the server. */
  refresh(keepError = false): void {
    const request = ++this.latest;
    this.busy = true;
    if (!keepError) this.error = '';
    this.api.post<Checkout>('/checkout/validate', { addressId: this.addressId, ...(this.methodId && { shippingMethodId: this.methodId }) }).subscribe({
      next: (q) => {
        if (request !== this.latest) return;
        this.busy = false;
        this.quote = q;
        // The server has just made a first-time shopper a buyer, so show the buyer menus.
        if (!this.auth.can('orders.place')) this.auth.reload().subscribe({ error: () => undefined });
        this.empty = !q.items.length;
        if (!q.shippingMethod && q.shippingOptions?.length) { this.methodId = q.shippingOptions[0].id; this.refresh(keepError); return; }
        if (!q.onlineAvailable) this.payment = 'cod';
        else if (!q.codAvailable) this.payment = 'online';
      },
      error: (e) => { if (request === this.latest) { this.busy = false; this.quote = undefined; this.error = errorMessage(e); } },
    });
  }
  canPay(q: Checkout): boolean { return q.onlineAvailable || q.codAvailable || q.totals.grandTotal === 0; }
  place(): void {
    if (this.placing) return;
    const total = this.quote!.totals.grandTotal;
    this.placing = this.busy = true;
    this.error = '';
    this.api.post<Order>('/orders', {
      addressId: this.addressId, shippingMethodId: this.methodId, paymentMethod: this.payment, expectedTotal: total,
      ...(this.note.trim() && { customerNote: this.note.trim() }), ...(this.gift && { isGift: true, giftMessage: this.giftMessage.trim() }),
    }, { 'Idempotency-Key': this.key }).subscribe({
      next: (o) => {
        this.cart.load().subscribe({ error: () => undefined });
        if (o.paymentMethod === 'online' && o.paymentStatus !== 'paid') this.router.navigate(['/orders', o._id, 'pay'], { replaceUrl: true });
        else { this.feedback.ok(`Order ${o.orderNumber} is placed`); this.router.navigate(['/orders', o._id], { replaceUrl: true }); }
      },
      error: (e) => {
        this.placing = this.busy = false;
        this.error = errorMessage(e);
        if (['TOTAL_CHANGED', 'CART_INVALID', 'CART_CHANGED', 'INSUFFICIENT_STOCK', 'SHIPPING_METHOD_INVALID', 'CART_EMPTY'].includes(errorCode(e))) this.refresh(true);
      },
    });
  }
}

@NgModule({ declarations: [CheckoutComponent], imports: [SharedModule, RouterModule.forChild([{ path: '', component: CheckoutComponent }])] })
export class CheckoutModule {}

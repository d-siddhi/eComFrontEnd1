import { Component, NgModule, OnInit } from '@angular/core';
import { RouterModule } from '@angular/router';
import { Observable } from 'rxjs';
import { errorMessage } from '../../core/api.service';
import { CartService } from '../../core/cart.service';
import { FeedbackService } from '../../core/feedback.service';
import { Cart, CartItem } from '../../core/models';
import { SharedModule } from '../../shared/shared.module';

@Component({
  template: `
    <div class="wrap page"><h1>Shopping cart</h1>
      <ng-container *ngIf="loaded && (cart.cart$ | async) as c; else wait">
        <div class="with-summary" *ngIf="c.items.length; else empty">
          <ul class="lines" [class.busy]="busy">
            <li *ngFor="let i of c.items; trackBy: byId"><app-zoom-photo [url]="i.product?.imageUrl" [name]="i.product?.name || ''"></app-zoom-photo>
              <div class="line-text"><a *ngIf="i.product; else gone" [routerLink]="['/products', i.product.slug]"><strong>{{ i.product.name }}</strong></a><ng-template #gone><strong>Withdrawn product</strong></ng-template>
                <span class="muted" *ngIf="i.variant">{{ i.variant.attributes | options }}</span><span class="muted">{{ i.unitPrice | money: c.currency }} each</span>
                <span class="saving" *ngIf="i.promotion">{{ i.promotion }}: −{{ i.promotionDiscount | money: c.currency }}</span>
                <span *ngFor="let x of i.issues" class="issue" [class.blocking]="x.blocking">{{ x.message }}</span></div>
              <div class="line-actions"><div class="stepper"><button type="button" [disabled]="busy || i.quantity <= 1" (click)="run(cart.setQuantity(i, i.quantity - 1))" aria-label="Fewer"><app-icon name="minus" [size]="16"></app-icon></button><output>{{ i.quantity }}</output>
                <button type="button" [disabled]="busy || i.quantity >= i.availableQuantity" (click)="run(cart.setQuantity(i, i.quantity + 1))" aria-label="More"><app-icon name="plus" [size]="16"></app-icon></button></div>
                <button type="button" class="link" [disabled]="busy" (click)="run(cart.remove(i))">Remove</button></div>
              <strong class="line-total">{{ i.lineTotal | money: c.currency }}</strong></li>
          </ul>
          <aside class="summary"><h2>Price details</h2>
            <p class="applied" *ngIf="c.couponCode; else couponForm"><span><app-icon name="tag" [size]="16"></app-icon> {{ c.couponCode }}</span><button type="button" class="link" (click)="run(cart.removeCoupon())">Remove</button></p>
            <p class="form-error" *ngIf="c.couponError">{{ c.couponError }}</p>
            <ng-template #couponForm><form class="coupon" (ngSubmit)="applyCoupon()"><input name="code" [(ngModel)]="code" placeholder="Coupon code" aria-label="Coupon code" /><button class="btn" [disabled]="busy || !code.trim()">Apply</button></form>
              <p class="form-error" *ngIf="couponError" role="alert">{{ couponError }}</p></ng-template>
            <app-totals [totals]="c.totals" [currency]="c.currency" [coupon]="c.coupon"></app-totals>
            <a class="btn primary cta large" *ngIf="c.canCheckout; else blocked" routerLink="/checkout">Go to checkout</a>
            <ng-template #blocked><p class="form-error">{{ c.couponError ? 'Remove the coupon to continue.' : 'Fix the items marked above to continue.' }}</p></ng-template></aside>
        </div>
      </ng-container>
      <ng-template #empty><app-empty icon="cart" title="Your cart is empty" text="Products you add will wait for you here."><a class="btn primary" routerLink="/products">Browse products</a></app-empty></ng-template>
      <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template></div>`,
})
export class CartComponent implements OnInit {
  loaded = false;
  busy = false;
  code = '';
  couponError = '';
  error = '';
  constructor(public cart: CartService, private feedback: FeedbackService) {}
  ngOnInit(): void { this.load(); }
  load(): void { this.error = ''; this.cart.load().subscribe({ next: () => (this.loaded = true), error: (e) => (this.error = errorMessage(e)) }); }
  run(change: Observable<Cart>): void {
    this.busy = true;
    change.subscribe({ next: () => (this.busy = false), error: (e) => { this.busy = false; this.feedback.error(e); } });
  }
  applyCoupon(): void {
    this.busy = true;
    this.couponError = '';
    this.cart.applyCoupon(this.code.trim()).subscribe({ next: () => { this.busy = false; this.code = ''; }, error: (e) => { this.busy = false; this.couponError = errorMessage(e); } });
  }
  byId(_: number, i: CartItem): string { return i.itemId; }
}

@NgModule({ declarations: [CartComponent], imports: [SharedModule, RouterModule.forChild([{ path: '', component: CartComponent }])] })
export class CartModule {}

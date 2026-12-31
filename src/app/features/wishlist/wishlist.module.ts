import { Component, NgModule, OnInit } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { ApiService, errorCode, errorMessage } from '../../core/api.service';
import { CartService } from '../../core/cart.service';
import { FeedbackService } from '../../core/feedback.service';
import { Cart, StockAlert, WishlistItem } from '../../core/models';
import { SharedModule } from '../../shared/shared.module';

@Component({
  template: `
    <h1>Wishlist</h1>
    <ng-container *ngIf="items; else wait">
      <ul class="lines" *ngIf="items.length; else empty"><li *ngFor="let i of items"><app-zoom-photo [url]="i.product?.imageUrl" [name]="i.product?.name || ''"></app-zoom-photo>
        <div class="line-text"><a *ngIf="i.product; else gone" [routerLink]="['/products', i.product.slug]"><strong>{{ i.product.name }}</strong></a><ng-template #gone><strong>Withdrawn product</strong></ng-template>
          <span class="muted" *ngIf="i.variant">{{ i.variant.attributes | options }}</span><span>{{ i.unitPrice | money }}</span><span class="issue" [class.blocking]="!i.isAvailable" *ngIf="problem(i) as p">{{ p }}</span></div>
        <div class="line-actions"><button type="button" class="btn small" *ngIf="i.isAvailable" [disabled]="busy" (click)="move(i)">{{ needsChoice(i) ? 'Choose options' : 'Move to cart' }}</button><button type="button" class="link" [disabled]="busy" (click)="remove(i)">Remove</button></div></li></ul>
      <section *ngIf="alerts.length"><h2>Waiting for stock</h2><p class="muted">We will tell you when these are back.</p>
        <ul class="lines"><li *ngFor="let a of alerts"><app-zoom-photo [url]="a.product.imageUrl" [name]="a.product.name"></app-zoom-photo><div class="line-text"><a [routerLink]="['/products', a.product.slug]"><strong>{{ a.product.name }}</strong></a><span class="muted" *ngIf="a.variant">{{ a.variant.attributes | options }}</span></div>
          <div class="line-actions"><button type="button" class="link" [disabled]="busy" (click)="stopWaiting(a)">Stop waiting</button></div></li></ul></section>
    </ng-container>
    <ng-template #empty><app-empty icon="heart" title="Nothing saved yet" text="Use “Save to wishlist” on any product to keep it here."><a class="btn primary" routerLink="/products">Browse products</a></app-empty></ng-template>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template>`,
})
export class WishlistComponent implements OnInit {
  items?: WishlistItem[];
  alerts: StockAlert[] = [];
  busy = false;
  error = '';
  constructor(private api: ApiService, private cart: CartService, private feedback: FeedbackService, private router: Router) {}
  ngOnInit(): void { this.load(); this.api.get<StockAlert[]>('/stock-alerts').subscribe({ next: (a) => (this.alerts = a), error: () => undefined }); }
  load(): void { this.error = ''; this.api.get<WishlistItem[]>('/wishlist').subscribe({ next: (i) => { this.items = i; this.busy = false; }, error: (e) => (this.error = errorMessage(e)) }); }
  needsChoice(i: WishlistItem): boolean { return i.issues.some((x) => x.code === 'VARIANT_REQUIRED'); }
  problem(i: WishlistItem): string { return i.issues.find((x) => x.code !== 'VARIANT_REQUIRED')?.message ?? ''; }
  remove(i: WishlistItem): void { this.busy = true; this.api.delete<WishlistItem[]>(`/wishlist/items/${i.itemId}`).subscribe({ next: (l) => { this.items = l; this.busy = false; }, error: (e) => this.fail(e) }); }
  stopWaiting(a: StockAlert): void { this.busy = true; this.api.delete<StockAlert[]>(`/stock-alerts/${a._id}`).subscribe({ next: (l) => { this.alerts = l; this.busy = false; }, error: (e) => this.fail(e) }); }
  move(i: WishlistItem): void {
    if (this.needsChoice(i)) { this.router.navigate(['/products', i.product!.slug]); return; }
    this.busy = true;
    this.cart.keep(this.api.post<Cart>(`/wishlist/items/${i.itemId}/move-to-cart`)).subscribe({
      next: () => { this.feedback.ok(`${i.product!.name} is in your cart`, { label: 'View cart', url: '/cart' }); this.load(); },
      error: (e) => { this.fail(e); if (errorCode(e) === 'INSUFFICIENT_STOCK') this.load(); },
    });
  }
  private fail(e: unknown): void { this.busy = false; this.feedback.error(e); }
}

@NgModule({ declarations: [WishlistComponent], imports: [SharedModule, RouterModule.forChild([{ path: '', component: WishlistComponent }])] })
export class WishlistModule {}

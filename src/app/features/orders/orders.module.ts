import { Component, NgModule, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { of } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { ApiService, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { CartService } from '../../core/cart.service';
import { hasInvoice, ORDER_STATUSES } from '../../core/constants';
import { FeedbackService } from '../../core/feedback.service';
import { Invoice, Order, OrderItem, Page } from '../../core/models';
import { SharedModule } from '../../shared/shared.module';

@Component({
  template: `
    <div class="section-head"><h1>Orders</h1><label class="inline">Show <select [ngModel]="status" (ngModelChange)="status = $event; load(1)"><option value="">All orders</option><option *ngFor="let s of statuses" [value]="s">{{ s | label }}</option></select></label></div>
    <ng-container *ngIf="page && !error; else wait">
      <ul class="records" *ngIf="page.data.length; else none"><li *ngFor="let o of page.data"><a [routerLink]="['/orders', o._id]">
        <span class="stack"><app-photo *ngFor="let i of o.items.slice(0, 3)" [url]="i.imageUrl" [seed]="i.name"></app-photo></span>
        <span class="grow"><strong>{{ names(o.items) }}</strong><span class="muted">{{ o.orderNumber }}, {{ o.createdAt | date: 'd MMM y' }}</span></span>
        <app-status [value]="o.status"></app-status><b>{{ o.totals.grandTotal | money: o.currency }}</b></a></li></ul>
      <app-pager [info]="page.pagination" (go)="load($event)"></app-pager></ng-container>
    <ng-template #none><app-empty icon="box" [title]="status ? 'No orders with this status' : 'No orders yet'"><a class="btn primary" routerLink="/products">Browse products</a></app-empty></ng-template>
    <ng-template #wait><app-loader [error]="error" (retry)="load(1)"></app-loader></ng-template>`,
})
export class OrdersComponent implements OnInit {
  readonly statuses = ORDER_STATUSES;
  page?: Page<Order>;
  status = '';
  error = '';
  constructor(private api: ApiService, private auth: AuthService) {}
  ngOnInit(): void { this.load(1); }
  load(page: number): void {
    this.error = '';
    // For staff the API returns every customer's orders, so narrow it to this person's own.
    const mine = this.auth.can('orders.view') ? { q: this.auth.user!.email } : {};
    this.api.list<Order>('/orders', { page, limit: 10, status: this.status, ...mine }).subscribe({ next: (p) => (this.page = p), error: (e) => (this.error = errorMessage(e)) });
  }
  names(items: OrderItem[]): string { return items[0].name + (items.length > 1 ? ` and ${items.length - 1} more` : ''); }
}

@Component({
  template: `
    <ng-container *ngIf="order as o; else wait">
      <div class="section-head"><div><h1>Order {{ o.orderNumber }}</h1><p class="muted">Placed {{ o.createdAt | date: "d MMMM y 'at' h:mm a" }}</p></div><app-status [value]="o.status"></app-status></div>
      <p class="notice" *ngIf="payable">This order is waiting for payment<ng-container *ngIf="o.reservationExpiresAt">. We are holding the items until {{ o.reservationExpiresAt | date: 'h:mm a, d MMM' }}</ng-container>. <a class="btn primary small" [routerLink]="['/orders', o._id, 'pay']">Pay {{ o.totals.grandTotal | money: o.currency }}</a></p>
      <p class="notice" *ngIf="o.status === 'cancelled'">Cancelled {{ $any(o).cancelledAt | date: 'd MMMM y' }}<ng-container *ngIf="o.cancelReason">: {{ o.cancelReason }}</ng-container></p>
      <app-progress [status]="o.status"></app-progress>
      <p *ngIf="o.estimatedDeliveryAt && !o.deliveredAt && o.status !== 'cancelled' && o.status !== 'returned'">Expected by <strong>{{ o.shipment?.estimatedDeliveryAt || o.estimatedDeliveryAt | date: 'EEEE, d MMMM' }}</strong></p>
      <div class="actions"><button type="button" class="btn primary" *ngIf="mine && !payable" [disabled]="busy" (click)="buyAgain()">{{ busy ? 'Adding to cart' : 'Buy again' }}</button><a class="btn" *ngIf="invoiced" [routerLink]="['/orders', o._id, 'invoice']">Invoice</a><button type="button" class="btn" *ngIf="mine && cancellable" (click)="cancel()">Cancel order</button>
        <a class="btn" *ngIf="mine && returnable" routerLink="/returns/new" [queryParams]="{ order: o._id }">Return or replace items</a><a class="btn" routerLink="/support/new" [queryParams]="{ order: o._id, number: o.orderNumber }">Get help</a></div>
      <ul class="lines"><li *ngFor="let i of o.items"><app-zoom-photo [url]="i.imageUrl" [name]="i.name"></app-zoom-photo><div class="line-text"><a [routerLink]="['/products', i.product]"><strong>{{ i.name }}</strong></a><span class="muted" *ngIf="i.attributes.length">{{ i.attributes | options }}</span><span class="muted">{{ i.quantity }} × {{ i.unitPrice | money: o.currency }}</span>
        <a class="btn small" *ngIf="mine && o.deliveredAt" [routerLink]="['/products', i.product]" fragment="reviews">Write a review</a></div><strong class="line-total">{{ i.lineTotal | money: o.currency }}</strong></li></ul>
      <div class="columns">
        <section><h2>Delivery</h2><address>{{ o.shippingAddress.recipientName }}<br />{{ o.shippingAddress.line1 }}<br /><ng-container *ngIf="o.shippingAddress.line2">{{ o.shippingAddress.line2 }}<br /></ng-container>{{ o.shippingAddress.city }}, {{ o.shippingAddress.state }} {{ o.shippingAddress.postalCode }}<br />{{ o.shippingAddress.phone }}</address>
          <p>{{ o.shippingMethod.name }} delivery</p>
          <p *ngIf="o.shipment as s">{{ s.courier }}<ng-container *ngIf="s.trackingNumber">, tracking number {{ s.trackingNumber }}</ng-container><br /><a class="btn small" *ngIf="s.trackingUrl" [href]="s.trackingUrl" target="_blank" rel="noopener">Track on the courier’s site</a></p>
          <ng-container *ngIf="o.shipment"><h3>Tracking</h3><app-timeline [events]="o.shipment.events"></app-timeline></ng-container></section>
        <section><h2>Payment</h2><p>{{ o.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online payment' }} <app-status [value]="o.paymentStatus"></app-status></p><app-totals [totals]="o.totals" [currency]="o.currency" [coupon]="o.coupon?.code" [delivery]="true"></app-totals></section>
        <section><h2>History</h2><app-timeline [events]="o.statusHistory"></app-timeline></section></div>
    </ng-container>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template>`,
})
export class OrderComponent implements OnInit {
  order?: Order;
  busy = false;
  error = '';
  private id = '';
  constructor(private cart: CartService, private router: Router, private api: ApiService, private route: ActivatedRoute, private auth: AuthService, private feedback: FeedbackService) {}
  ngOnInit(): void { this.route.paramMap.subscribe((p) => { this.id = p.get('id')!; this.load(); }); }
  load(): void { this.error = ''; this.api.get<Order>(`/orders/${this.id}`).subscribe({ next: (o) => (this.order = o), error: (e) => (this.error = errorMessage(e)) }); }
  get invoiced(): boolean { return hasInvoice(this.order!); }
  buyAgain(): void {
    this.busy = true;
    this.cart.buyAgain(this.id).subscribe({ next: (added) => { this.busy = false; if (added) this.router.navigateByUrl('/cart'); }, error: (e) => { this.busy = false; this.feedback.error(e); } });
  }
  get mine(): boolean { return this.order!.user === this.auth.user?.id; }
  get payable(): boolean { const o = this.order!; return this.mine && o.paymentMethod === 'online' && o.status === 'placed' && ['pending', 'failed'].includes(o.paymentStatus); }
  get cancellable(): boolean { return environment.cancellableStatuses.includes(this.order!.status); }
  get returnable(): boolean { return this.order!.status === 'delivered' && this.order!.items.some((i) => canReturn(this.order!, i)); }
  cancel(): void {
    this.feedback.ask({ title: 'Cancel this order?', text: this.order!.paymentStatus === 'paid' ? 'We will review your refund once the order is cancelled.' : 'The items will go back on sale.', confirm: 'Cancel order', danger: true, reasonLabel: 'Why are you cancelling?', reasonMin: 3 })
      .subscribe((reason) => this.api.post(`/orders/${this.id}/cancel`, { reason }).subscribe({ next: () => { this.feedback.ok('Order cancelled'); this.load(); }, error: (e) => { this.feedback.error(e); this.load(); } }));
  }
}


/** Mirrors the server's return rules, so the button only appears when a request can succeed. */
function canReturn(o: Order, i: OrderItem): boolean {
  return i.isReturnable && i.returnableQuantity > 0 && !!o.deliveredAt && Date.now() <= new Date(o.deliveredAt).getTime() + i.returnWindowDays * 86400000;
}

interface Payment { _id: string; provider: string; amount: number; currency: string; status: string; }

/** Collects an online payment. The result always comes from the server, never from the browser. */
@Component({
  template: `
    <div class="pay" *ngIf="payment as p; else wait"><h1>Pay {{ p.amount | money: p.currency }}</h1>
      <ng-container *ngIf="p.provider === 'mock'; else gateway"><p class="notice">The store is using a test payment service. No money will be taken.</p>
        <p class="form-error" *ngIf="failed" role="alert">The payment did not go through. Your order is still held for you, so you can try again.</p>
        <div class="actions"><button type="button" class="btn primary cta large" [disabled]="busy" (click)="simulate('success')">{{ busy ? 'Checking payment' : 'Complete test payment' }}</button><button type="button" class="btn" [disabled]="busy" (click)="simulate('failed')">Test a failed payment</button></div></ng-container>
      <ng-template #gateway><p>Finish the payment with {{ p.provider }}, then check its status here.</p><a class="btn primary" [routerLink]="['/orders', id]">Check order status</a></ng-template>
      <p><a class="btn" [routerLink]="['/orders', id]">Pay later</a></p></div>
    <ng-template #wait><app-loader [error]="error" (retry)="start()"></app-loader><p *ngIf="error"><a class="btn" [routerLink]="['/orders', id]">Back to the order</a></p></ng-template>`,
})
export class PayComponent implements OnInit {
  readonly id = this.route.snapshot.paramMap.get('id')!;
  payment?: Payment;
  busy = false;
  failed = false;
  error = '';
  constructor(private api: ApiService, private route: ActivatedRoute, private router: Router, private feedback: FeedbackService) {}
  ngOnInit(): void { this.start(); }
  start(): void { this.error = ''; this.api.post<{ payment: Payment }>('/payments/initiate', { orderId: this.id }).subscribe({ next: (r) => (this.payment = r.payment), error: (e) => (this.error = errorMessage(e)) }); }
  simulate(outcome: string): void {
    this.busy = true;
    this.failed = false;
    this.api.post<Payment>(`/payments/${this.payment!._id}/simulate`, { outcome }).pipe(
      switchMap((p) => (p.status === 'success' ? of(null)
        // A failed attempt is closed, so open a new one for the next try.
        : this.api.post<{ payment: Payment }>('/payments/initiate', { orderId: this.id }))),
      catchError((e) => { this.feedback.error(e); return of(undefined); }),
    ).subscribe((next) => {
      this.busy = false;
      if (next === null) { this.feedback.ok('Payment received. Thank you.'); this.router.navigate(['/orders', this.id], { replaceUrl: true }); }
      else if (next) { this.payment = next.payment; this.failed = true; }
    });
  }
}

/** A page made to be printed, or saved as a PDF from the print window. */
@Component({
  template: `
    <ng-container *ngIf="invoice as i; else wait">
      <div class="actions no-print"><button type="button" class="btn primary" (click)="print()">Print or save as PDF</button><a class="btn" [routerLink]="['/orders', id]">Back to the order</a></div>
      <article class="invoice">
        <div class="section-head"><div><h1>Invoice</h1><p>Order {{ i.orderNumber }}<br />{{ i.createdAt | date: 'd MMMM y' }}</p></div>
          <address><strong>{{ i.store.name }}</strong><ng-container *ngIf="i.store.email"><br />{{ i.store.email }}</ng-container><ng-container *ngIf="i.store.phone"><br />{{ i.store.phone }}</ng-container><ng-container *ngIf="i.store.taxNumber"><br />Tax number {{ i.store.taxNumber }}</ng-container></address></div>
        <div class="columns"><section><h2>Customer</h2><p>{{ i.customer.name }}<br />{{ i.customer.email }}</p></section>
          <section><h2>Delivered to</h2><address>{{ i.shippingAddress.recipientName }}<br />{{ i.shippingAddress.line1 }}<br /><ng-container *ngIf="i.shippingAddress.line2">{{ i.shippingAddress.line2 }}<br /></ng-container>{{ i.shippingAddress.city }}, {{ i.shippingAddress.state }} {{ i.shippingAddress.postalCode }}</address></section></div>
        <div class="table-wrap"><table><thead><tr><th>Item</th><th class="num">Price</th><th class="num">Quantity</th><th class="num" *ngIf="discounted">Discount</th><th class="num" *ngIf="i.totals.tax">Tax</th><th class="num">Total</th></tr></thead>
          <tbody><tr *ngFor="let l of i.items"><td>{{ l.name }}<small class="muted">{{ l.sku }}<ng-container *ngIf="l.attributes.length">, {{ l.attributes | options }}</ng-container></small><small class="muted" *ngIf="l.soldBy">Sold by {{ l.soldBy }}</small></td><td class="num">{{ l.unitPrice | money: i.currency }}</td><td class="num">{{ l.quantity }}</td><td class="num" *ngIf="discounted">{{ l.discount | money: i.currency }}</td><td class="num" *ngIf="i.totals.tax">{{ l.taxAmount | money: i.currency }}<small class="muted">{{ l.taxRate }}%</small></td><td class="num">{{ l.lineTotal | money: i.currency }}</td></tr></tbody></table></div>
        <div class="invoice-end"><p>{{ i.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online payment' }} <app-status [value]="i.paymentStatus"></app-status></p><app-totals [totals]="i.totals" [currency]="i.currency" [coupon]="i.couponCode" [delivery]="true"></app-totals></div>
      </article></ng-container>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader><p *ngIf="error"><a class="btn" [routerLink]="['/orders', id]">Back to the order</a></p></ng-template>`,
})
export class InvoiceComponent implements OnInit {
  readonly id = this.route.snapshot.paramMap.get('id')!;
  invoice?: Invoice;
  error = '';
  constructor(private api: ApiService, private route: ActivatedRoute) {}
  ngOnInit(): void { this.load(); }
  load(): void { this.error = ''; this.api.get<Invoice>(`/orders/${this.id}/invoice`).subscribe({ next: (i) => (this.invoice = i), error: (e) => (this.error = errorMessage(e)) }); }
  get discounted(): boolean { return this.invoice!.items.some((l) => l.discount > 0); }
  print(): void { window.print(); }
}

@NgModule({
  declarations: [OrdersComponent, OrderComponent, InvoiceComponent, PayComponent],
  imports: [SharedModule, RouterModule.forChild([{ path: '', component: OrdersComponent, title: 'Orders' }, { path: ':id', component: OrderComponent, title: 'Order' }, { path: ':id/invoice', component: InvoiceComponent, title: 'Invoice' }, { path: ':id/pay', component: PayComponent, title: 'Payment' }])],
})
export class OrdersModule {}

import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { hasInvoice, humanize, ORDER_NEXT, SHIPMENT_NEXT } from '../../core/constants';
import { FeedbackService } from '../../core/feedback.service';
import { Order } from '../../core/models';
import { FormPanel } from '../../shared/dialogs';
import { ResourcesService } from './resources.service';

@Component({
  template: `
    <ng-container *ngIf="order as o; else wait"><nav class="crumbs"><app-icon name="left" [size]="14"></app-icon><a routerLink="/admin/orders">Orders</a></nav>
      <div class="section-head"><div><h1>{{ o.orderNumber }}</h1><p class="muted">Placed {{ o.createdAt | date: "d MMMM y 'at' h:mm a" }}</p></div><div class="inline"><a class="btn small" *ngIf="invoiced" [routerLink]="['/orders', o._id, 'invoice']">Invoice</a><app-status [value]="o.status"></app-status></div></div>
      <app-progress [status]="o.status"></app-progress>
      <div class="actions" *ngIf="canProcess"><button type="button" class="btn primary" *ngFor="let s of steps" [disabled]="busy || (s === 'confirmed' && unpaid)" (click)="move(s)">Mark as {{ name(s).toLowerCase() }}</button>
        <button type="button" class="btn primary" *ngIf="o.status === 'packed' && !o.shipment" (click)="ship()">Create shipment</button><button type="button" class="btn primary" *ngIf="shipmentOpen" (click)="panel = resources.shipmentStatusPanel(o.shipment)">Update shipment</button><button type="button" class="btn" *ngIf="shipmentOpen" (click)="panel = resources.shipmentDetailsPanel(o.shipment)">Edit tracking</button><button type="button" class="btn" *ngIf="shipmentOpen" (click)="panel = resources.partnerPanel(o.shipment)">{{ o.shipment?.deliveryPartner ? 'Change delivery partner' : 'Assign delivery partner' }}</button>
        <button type="button" class="btn" *ngIf="cancellable" [disabled]="busy" (click)="cancel()">Cancel order</button></div>
      <p class="notice" *ngIf="unpaid">Waiting for the online payment. The order can be confirmed once it is paid.</p><p class="notice" *ngIf="o.cancelReason">Cancelled: {{ o.cancelReason }}</p>
      <div class="table-wrap"><table><thead><tr><th>Item</th><th class="num">Price</th><th class="num">Quantity</th><th class="num">Total</th></tr></thead><tbody><tr *ngFor="let i of o.items"><td>{{ i.name }}<small class="muted">{{ i.sku }}<ng-container *ngIf="i.attributes.length">, {{ i.attributes | options }}</ng-container></small></td><td class="num">{{ i.unitPrice | money: o.currency }}</td><td class="num">{{ i.quantity }}</td><td class="num">{{ i.lineTotal | money: o.currency }}</td></tr></tbody></table></div>
      <div class="columns"><section><h2>Customer</h2><p>{{ o.customer.name }}<br />{{ o.customer.email }}<br />{{ o.customer.phone }}</p><h3>Deliver to</h3><address>{{ o.shippingAddress.recipientName }}<br />{{ o.shippingAddress.line1 }}<br /><ng-container *ngIf="o.shippingAddress.line2">{{ o.shippingAddress.line2 }}<br /></ng-container><ng-container *ngIf="o.shippingAddress.landmark">Near {{ o.shippingAddress.landmark }}<br /></ng-container>{{ o.shippingAddress.city }}, {{ o.shippingAddress.state }} {{ o.shippingAddress.postalCode }}<br />{{ o.shippingAddress.phone }}</address><p>{{ o.shippingMethod.name }} delivery</p>
          <p *ngIf="o.shippingAddress.deliveryInstructions"><strong>Instructions:</strong> {{ o.shippingAddress.deliveryInstructions }}</p><p *ngIf="o.customerNote"><strong>Customer note:</strong> {{ o.customerNote }}</p><p *ngIf="o.isGift"><strong>Gift:</strong> {{ o.giftMessage || 'no message' }}</p></section>
        <section><h2>Payment</h2><p>{{ o.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online payment' }} <app-status [value]="o.paymentStatus"></app-status></p><app-totals [totals]="o.totals" [currency]="o.currency" [coupon]="o.coupon?.code" [delivery]="true"></app-totals></section>
        <section><ng-container *ngIf="o.shipment as s"><h2>Shipment</h2><p>{{ s.shipmentNumber }}, {{ s.courier }}<br />{{ s.trackingNumber || 'No tracking number' }}<ng-container *ngIf="s.deliveryPartner as d"><br />Delivered by {{ d.firstName }} {{ d.lastName }} {{ d.phone }}</ng-container></p><app-timeline [events]="s.events"></app-timeline></ng-container><h2>History</h2><app-timeline [events]="o.statusHistory"></app-timeline></section></div></ng-container>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template><app-form-panel *ngIf="panel" [panel]="panel" (closed)="panel = undefined" (saved)="panel = undefined; load()"></app-form-panel>`,
})
export class OrderAdminComponent implements OnInit {
  readonly name = humanize;
  readonly canProcess = this.auth.can('orders.process');
  order?: Order;
  panel?: FormPanel;
  busy = false;
  error = '';
  private readonly id = this.route.snapshot.paramMap.get('id');
  constructor(public resources: ResourcesService, private api: ApiService, private route: ActivatedRoute, private auth: AuthService, private feedback: FeedbackService) {}
  ngOnInit(): void { this.load(); }
  load(): void { this.error = ''; this.api.get<Order>(`/orders/${this.id}`).subscribe({ next: (o) => { this.order = o; this.busy = false; }, error: (e) => { this.busy = false; this.error = errorMessage(e); } }); }
  get invoiced(): boolean { return hasInvoice(this.order!); }
  get steps(): string[] { return (ORDER_NEXT[this.order!.status] ?? []).filter((s) => s !== 'cancelled'); }
  get cancellable(): boolean { return (ORDER_NEXT[this.order!.status] ?? []).includes('cancelled'); }
  get unpaid(): boolean { const o = this.order!; return o.status === 'placed' && o.paymentMethod === 'online' && o.paymentStatus !== 'paid'; }
  get shipmentOpen(): boolean { const o = this.order!; return !!o.shipment && !!SHIPMENT_NEXT[o.shipment.status] && o.status !== 'cancelled'; }
  move(status: string, note?: string): void {
    this.busy = true;
    this.api.patch(`/orders/${this.id}/status`, { status, ...(note && { note }) }).subscribe({ next: () => { this.feedback.ok(`Order is now ${humanize(status).toLowerCase()}`); this.load(); }, error: (e) => { this.feedback.error(e); this.load(); } });
  }
  cancel(): void { this.feedback.ask({ title: 'Cancel this order?', text: 'The stock is released and the customer is told. If the order was paid, a refund request is created.', confirm: 'Cancel order', danger: true, reasonLabel: 'Reason, shown to the customer' }).subscribe((r) => this.move('cancelled', r)); }
  ship(): void {
    this.panel = { title: 'Create shipment', submit: 'Create shipment', done: 'Shipment created', fields: [{ key: 'courier', label: 'Courier', required: true }, { key: 'trackingNumber', label: 'Tracking number' }, { key: 'trackingUrl', label: 'Tracking link', hint: 'Starting with https://' }, { key: 'packageCount', label: 'Packages', type: 'number', min: 1, default: 1, half: true }, { key: 'weightGrams', label: 'Weight (grams)', type: 'number', min: 0, half: true }, { key: 'deliveryPartner', label: 'Delivery partner', type: 'select', options: this.resources.partners(), hint: 'Leave empty when a courier company delivers' }, { key: 'estimatedDeliveryAt', label: 'Expected delivery', type: 'datetime' }], run: (b) => this.api.post('/shipments', { ...b, orderId: this.id }) };
  }
}

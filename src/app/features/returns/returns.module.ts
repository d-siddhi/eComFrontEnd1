import { Component, NgModule, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api.service';
import { RETURN_REASONS, toOptions } from '../../core/constants';
import { FeedbackService } from '../../core/feedback.service';
import { OwnRecordsGuard } from '../../core/guards';
import { Order, OrderItem, Page, ReturnRequest } from '../../core/models';
import { SharedModule } from '../../shared/shared.module';

@Component({
  template: `
    <h1>Returns</h1>
    <ng-container *ngIf="page && !error; else wait">
      <ul class="records" *ngIf="page.data.length; else none"><li *ngFor="let r of page.data"><a [routerLink]="['/returns', r._id]"><span class="grow"><strong>{{ r.items[0].name }}<ng-container *ngIf="r.items.length > 1"> and {{ r.items.length - 1 }} more</ng-container></strong><span class="muted">{{ r.type | label }} for order {{ r.order?.orderNumber }}, {{ r.createdAt | date: 'd MMM y' }}</span></span><app-status [value]="r.status"></app-status></a></li></ul>
      <app-pager [info]="page.pagination" (go)="load($event)"></app-pager></ng-container>
    <ng-template #none><app-empty icon="undo" title="No returns" text="To return something, open a delivered order and choose the items."><a class="btn primary" routerLink="/orders">View orders</a></app-empty></ng-template>
    <ng-template #wait><app-loader [error]="error" (retry)="load(1)"></app-loader></ng-template>`,
})
export class ReturnsComponent implements OnInit {
  page?: Page<ReturnRequest>;
  error = '';
  constructor(private api: ApiService) {}
  ngOnInit(): void { this.load(1); }
  load(page: number): void { this.error = ''; this.api.list<ReturnRequest>('/returns', { page }).subscribe({ next: (p) => (this.page = p), error: (e) => (this.error = errorMessage(e)) }); }
}

interface Line { item: OrderItem; on: boolean; quantity: number; reason: string; }

@Component({
  template: `
    <h1>Return or replace items</h1>
    <form *ngIf="order as o; else wait" (ngSubmit)="submit()">
      <p class="muted">Order {{ o.orderNumber }}</p>
      <h2>Which items?</h2>
      <div class="option return-line" *ngFor="let l of lines; let n = index" [class.on]="l.on"><label class="check"><input type="checkbox" [name]="'on' + n" [(ngModel)]="l.on" /> <strong>{{ l.item.name }}</strong> <span class="muted">{{ l.item.attributes | options }}</span></label>
        <div class="fields" *ngIf="l.on"><app-field class="half" label="Quantity"><select [name]="'q' + n" [(ngModel)]="l.quantity"><option *ngFor="let q of upTo(l.item.returnableQuantity)" [ngValue]="q">{{ q }}</option></select></app-field>
          <app-field class="half" label="Reason"><select [name]="'r' + n" [(ngModel)]="l.reason"><option value="">Choose</option><option *ngFor="let r of reasons" [value]="r.value">{{ r.label }}</option></select></app-field></div></div>
      <app-empty *ngIf="!lines.length" icon="undo" title="Nothing in this order can be returned" text="The return period may have ended, or these items are already being returned."></app-empty>
      <ng-container *ngIf="lines.length"><h2>What would you like?</h2>
        <label class="option" [class.on]="type === 'refund'"><input type="radio" name="type" value="refund" [(ngModel)]="type" /><span><strong>Refund</strong><br />Your money back once we have checked the items</span></label>
        <label class="option" [class.on]="type === 'replacement'"><input type="radio" name="type" value="replacement" [(ngModel)]="type" /><span><strong>Replacement</strong><br />The same item sent again</span></label>
        <app-field label="Tell us more" [optional]="true"><textarea rows="3" name="description" maxlength="1000" [(ngModel)]="description"></textarea></app-field>
        <div class="field"><span class="field-label">Photos <em>optional</em></span><app-image-input name="images" [multiple]="true" [(ngModel)]="images"></app-image-input></div>
        <p class="form-error" *ngIf="problem" role="alert">{{ problem }}</p><button class="btn primary large" [disabled]="busy">{{ busy ? 'Sending' : 'Send request' }}</button></ng-container></form>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template>`,
})
export class NewReturnComponent implements OnInit {
  readonly reasons = toOptions(RETURN_REASONS);
  order?: Order;
  lines: Line[] = [];
  type = 'refund';
  description = '';
  images: string[] = [];
  busy = false;
  problem = '';
  error = '';
  constructor(private api: ApiService, private route: ActivatedRoute, private router: Router, private feedback: FeedbackService) {}
  ngOnInit(): void { this.load(); }
  load(): void {
    this.error = '';
    const id = this.route.snapshot.queryParamMap.get('order');
    if (!id) { this.router.navigateByUrl('/orders'); return; }
    this.api.get<Order>(`/orders/${id}`).subscribe({
      next: (o) => {
        this.order = o;
        const end = (i: OrderItem) => new Date(o.deliveredAt ?? 0).getTime() + i.returnWindowDays * 86400000;
        this.lines = o.items.filter((i) => o.status === 'delivered' && i.isReturnable && i.returnableQuantity > 0 && Date.now() <= end(i))
          .map((item) => ({ item, on: false, quantity: item.returnableQuantity, reason: '' }));
        if (this.lines.length === 1) this.lines[0].on = true;
      },
      error: (e) => (this.error = errorMessage(e)),
    });
  }
  upTo(n: number): number[] { return Array.from({ length: n }, (_, i) => i + 1); }
  submit(): void {
    const chosen = this.lines.filter((l) => l.on);
    this.problem = !chosen.length ? 'Choose at least one item.' : chosen.some((l) => !l.reason) ? 'Choose a reason for each item.' : '';
    if (this.problem) return;
    this.busy = true;
    this.api.post<ReturnRequest>('/returns', {
      orderId: this.order!._id, type: this.type, images: this.images, ...(this.description.trim() && { description: this.description.trim() }),
      items: chosen.map((l) => ({ orderItem: l.item._id, quantity: l.quantity, reason: l.reason })),
    }).subscribe({
      next: (r) => { this.feedback.ok(`Request ${r.returnNumber} is sent`); this.router.navigate(['/returns', r._id], { replaceUrl: true }); },
      error: (e) => { this.busy = false; this.problem = errorMessage(e); },
    });
  }
}

@Component({
  template: `
    <ng-container *ngIf="request as r; else wait">
      <div class="section-head"><div><h1>Return {{ r.returnNumber }}</h1><p class="muted">{{ r.type | label }} requested {{ r.createdAt | date: 'd MMMM y' }}. <a class="btn small" [routerLink]="['/orders', r.order]">View order</a></p></div><app-status [value]="r.status"></app-status></div>
      <form class="notice" *ngIf="r.status === 'info_requested'" (ngSubmit)="reply()"><h2>We need more information</h2><p>{{ r.decisionNote }}</p>
        <app-field label="Your answer"><textarea rows="3" name="answer" maxlength="1000" [(ngModel)]="answer"></textarea></app-field><app-image-input name="images" [multiple]="true" [(ngModel)]="images"></app-image-input>
        <button class="btn primary" [disabled]="busy || !answer.trim()">Send answer</button></form>
      <p class="notice" *ngIf="r.status === 'rejected'">This request was declined: {{ r.decisionNote }}</p>
      <p class="notice" *ngIf="r.status === 'approved'">Approved. Please send the items back, with the return number {{ r.returnNumber }} on the parcel.</p>
      <p class="notice" *ngIf="r.replacementTrackingNumber">Your replacement is on its way with {{ r.replacementCourier }}, tracking number {{ r.replacementTrackingNumber }}.</p>
      <div class="table-wrap"><table><thead><tr><th>Item</th><th>Reason</th><th class="num">Quantity</th><th class="num">Refund</th></tr></thead><tbody><tr *ngFor="let i of r.items"><td>{{ i.name }}<br /><span class="muted">{{ i.sku }}</span></td><td>{{ i.reason | label }}</td><td class="num">{{ i.quantity }}</td><td class="num">{{ i.refundAmount ? (i.refundAmount | money) : '–' }}</td></tr></tbody></table></div>
      <p *ngIf="r.description">{{ r.description }}</p>
      <div class="photo-row" *ngIf="r.images.length"><app-zoom-photo *ngFor="let i of r.images; let n = index" [url]="i" name="Your photo" [images]="r.images" [index]="n"></app-zoom-photo></div>
      <h2>History</h2><app-timeline [events]="r.statusHistory"></app-timeline>
    </ng-container>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template>`,
})
export class ReturnComponent implements OnInit {
  request?: ReturnRequest;
  answer = '';
  images: string[] = [];
  busy = false;
  error = '';
  private readonly id = this.route.snapshot.paramMap.get('id');
  constructor(private api: ApiService, private route: ActivatedRoute, private feedback: FeedbackService) {}
  ngOnInit(): void { this.load(); }
  load(): void { this.error = ''; this.api.get<ReturnRequest>(`/returns/${this.id}`).subscribe({ next: (r) => (this.request = r), error: (e) => (this.error = errorMessage(e)) }); }
  reply(): void {
    this.busy = true;
    this.api.post<ReturnRequest>(`/returns/${this.id}/information`, { description: this.answer.trim(), images: this.images }).subscribe({ next: (r) => { this.request = r; this.busy = false; this.feedback.ok('Thank you. We will look at it again.'); }, error: (e) => { this.busy = false; this.feedback.error(e); } });
  }
}

@NgModule({
  declarations: [ReturnsComponent, NewReturnComponent, ReturnComponent],
  imports: [SharedModule, RouterModule.forChild([
    { path: '', component: ReturnsComponent, canActivate: [OwnRecordsGuard], data: { readsAll: 'returns.view', adminUrl: '/admin/returns' } },
    { path: 'new', component: NewReturnComponent, title: 'New return' }, { path: ':id', component: ReturnComponent }])],
})
export class ReturnsModule {}

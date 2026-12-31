import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Observable } from 'rxjs';
import { ApiService, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { FeedbackService } from '../../core/feedback.service';
import { ReturnRequest } from '../../core/models';
import { FormPanel } from '../../shared/dialogs';

@Component({
  template: `
    <ng-container *ngIf="request as r; else wait"><nav class="crumbs"><app-icon name="left" [size]="14"></app-icon><a routerLink="/admin/returns">Returns</a></nav>
      <div class="section-head"><div><h1>{{ r.returnNumber }}</h1><p class="muted">{{ r.type | label }} requested {{ r.createdAt | date: 'd MMMM y' }}. <a class="btn small" *ngIf="seesOrders" [routerLink]="['/admin/orders', r.order]">View order</a></p></div><app-status [value]="r.status"></app-status></div>
      <div class="actions" *ngIf="canDecide && deciding"><button type="button" class="btn primary" (click)="decide('approved', 'Approve return', false)">Approve</button><button type="button" class="btn" *ngIf="r.status === 'requested'" (click)="run(api.patch('/returns/' + r._id + '/decision', { decision: 'under_review' }))">Start review</button><button type="button" class="btn" *ngIf="r.status !== 'info_requested'" (click)="decide('info_requested', 'Ask for more information', true)">Ask for information</button><button type="button" class="btn" (click)="decide('rejected', 'Reject return', true)">Reject</button></div>
      <div class="actions" *ngIf="r.status === 'approved' && canReceive"><button type="button" class="btn primary" (click)="run(api.patch('/returns/' + r._id + '/received', {}))">Mark as received</button></div>
      <div class="actions" *ngIf="r.status === 'inspected' && r.type === 'replacement' && canReplace"><button type="button" class="btn primary" (click)="replace()">Send replacement</button></div>
      <p class="notice" *ngIf="r.status === 'inspected' && r.type === 'refund'">Inspected. Finance now approves the refund under Refunds.</p>
      <div class="table-wrap"><table><thead><tr><th>Item</th><th>Reason</th><th class="num">Quantity</th><th class="num">Accepted</th><th class="num">Restocked</th><th class="num">Refund</th></tr></thead><tbody><tr *ngFor="let i of r.items"><td>{{ i.name }}<small class="muted">{{ i.sku }}</small></td><td>{{ i.reason | label }}<small class="muted">{{ i.condition }}</small></td><td class="num">{{ i.quantity }}</td><td class="num">{{ i.acceptedQuantity ?? '–' }}</td><td class="num">{{ i.restockedQuantity ?? '–' }}</td><td class="num">{{ i.refundAmount ? (i.refundAmount | money) : '–' }}</td></tr></tbody></table></div>
      <form class="panel" *ngIf="r.status === 'item_received' && canInspect" (ngSubmit)="inspect()"><h2>Inspection</h2><p class="muted">Accepted units are refunded or replaced. Only restocked units go back on sale.</p>
        <fieldset class="fields" *ngFor="let c of checks; let n = index"><legend>{{ c.name }}</legend><app-field class="half" label="Accepted"><input type="number" min="0" [max]="c.quantity" [name]="'a' + n" [(ngModel)]="c.acceptedQuantity" /></app-field><app-field class="half" label="Back to stock"><input type="number" min="0" [max]="c.quantity" [name]="'s' + n" [(ngModel)]="c.restockQuantity" /></app-field><app-field label="Condition"><input [name]="'c' + n" [(ngModel)]="c.condition" /></app-field></fieldset>
        <p class="form-error" *ngIf="problem" role="alert">{{ problem }}</p><button class="btn primary" [disabled]="busy">Save inspection</button></form>
      <h2>What the customer said</h2><p class="prose">{{ r.description || 'No description' }}</p><div class="photo-row" *ngIf="r.images.length"><app-zoom-photo *ngFor="let i of r.images; let n = index" [url]="i" name="Photo from the customer" [images]="r.images" [index]="n"></app-zoom-photo></div>
      <h2>History</h2><app-timeline [events]="r.statusHistory"></app-timeline></ng-container>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template><app-form-panel *ngIf="panel" [panel]="panel" (closed)="panel = undefined" (saved)="panel = undefined; load()"></app-form-panel>`,
})
export class ReturnAdminComponent implements OnInit {
  readonly canDecide = this.auth.can('returns.decide');
  readonly canReceive = this.auth.can('returns.receive');
  readonly canInspect = this.auth.can('returns.inspect');
  readonly canReplace = this.auth.can('returns.replace');
  readonly seesOrders = this.auth.can('orders.view');
  request?: ReturnRequest;
  checks: { itemId: string; name: string; quantity: number; acceptedQuantity: number; restockQuantity: number; condition: string }[] = [];
  panel?: FormPanel;
  busy = false;
  problem = '';
  error = '';
  private readonly id = this.route.snapshot.paramMap.get('id');
  constructor(public api: ApiService, private route: ActivatedRoute, private auth: AuthService, private feedback: FeedbackService) {}
  ngOnInit(): void { this.load(); }
  get deciding(): boolean { return ['requested', 'under_review', 'info_requested'].includes(this.request!.status); }
  load(): void {
    this.error = '';
    this.api.get<ReturnRequest>(`/returns/${this.id}`).subscribe({
      next: (r) => { this.request = r; this.busy = false; this.checks = r.items.map((i) => ({ itemId: i._id, name: `${i.name}, ${i.quantity} returned`, quantity: i.quantity, acceptedQuantity: i.quantity, restockQuantity: 0, condition: '' })); },
      error: (e) => (this.error = errorMessage(e)),
    });
  }
  run(request: Observable<unknown>): void { this.busy = true; request.subscribe({ next: () => { this.feedback.ok('Return updated'); this.load(); }, error: (e) => { this.busy = false; this.feedback.error(e); } }); }
  decide(decision: string, title: string, required: boolean): void {
    this.panel = { title, submit: title, danger: decision === 'rejected', done: 'Return updated', fields: [{ key: 'note', label: 'Message to the customer', type: 'textarea', required }], run: (b) => this.api.patch(`/returns/${this.id}/decision`, { ...b, decision }) };
  }
  inspect(): void {
    this.problem = this.checks.some((c) => !c.condition.trim()) ? 'Describe the condition of each item.' : this.checks.some((c) => [c.acceptedQuantity, c.restockQuantity].some((n) => n === null || n < 0 || n > c.quantity)) ? 'Quantities cannot be more than what was returned.' : '';
    if (this.problem) return;
    this.run(this.api.patch(`/returns/${this.id}/inspection`, { items: this.checks.map(({ name, quantity, ...c }) => ({ ...c, condition: c.condition.trim() })) }));
  }
  replace(): void { this.panel = { title: 'Send replacement', submit: 'Mark as sent', done: 'Replacement recorded', intro: 'The replacement is taken from stock.', fields: [{ key: 'courier', label: 'Courier', required: true }, { key: 'trackingNumber', label: 'Tracking number', required: true }, { key: 'note', label: 'Note', type: 'textarea' }], run: (b) => this.api.patch(`/returns/${this.id}/replacement`, b) }; }
}

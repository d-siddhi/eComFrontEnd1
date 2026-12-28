import { Component, NgModule, OnInit } from '@angular/core';
import { RouterModule } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api.service';
import { Page } from '../../core/models';
import { SharedModule } from '../../shared/shared.module';

interface PaymentRow { _id: string; order: { _id: string; orderNumber: string } | null; method: string; amount: number; currency: string; status: string; refundedAmount: number; createdAt: string; providerReference: string; }

@Component({
  template: `
    <h1>Payments</h1>
    <ng-container *ngIf="page && !error; else wait">
      <div class="table-wrap" *ngIf="page.data.length; else none"><table><thead><tr><th>Date</th><th>Order</th><th>Method</th><th>Status</th><th class="num">Amount</th><th class="num">Refunded</th></tr></thead>
        <tbody><tr *ngFor="let p of page.data"><td>{{ p.createdAt | date: 'd MMM y' }}</td><td><a *ngIf="p.order" [routerLink]="['/orders', p.order._id]">{{ p.order.orderNumber }}</a></td><td>{{ p.method === 'cod' ? 'Cash on delivery' : 'Online' }}</td><td><app-status [value]="p.status"></app-status></td><td class="num">{{ p.amount | money: p.currency }}</td><td class="num">{{ p.refundedAmount ? (p.refundedAmount | money: p.currency) : '–' }}</td></tr></tbody></table></div>
      <app-pager [info]="page.pagination" (go)="load($event)"></app-pager></ng-container>
    <ng-template #none><app-empty icon="card" title="No payments yet" text="Payments and refunds for your orders will be listed here."></app-empty></ng-template>
    <ng-template #wait><app-loader [error]="error" (retry)="load(1)"></app-loader></ng-template>`,
})
export class PaymentsComponent implements OnInit {
  page?: Page<PaymentRow>;
  error = '';
  constructor(private api: ApiService) {}
  ngOnInit(): void { this.load(1); }
  load(page: number): void { this.error = ''; this.api.list<PaymentRow>('/payments', { page }).subscribe({ next: (p) => (this.page = p), error: (e) => (this.error = errorMessage(e)) }); }
}

@NgModule({ declarations: [PaymentsComponent], imports: [SharedModule, RouterModule.forChild([{ path: '', component: PaymentsComponent }])] })
export class PaymentsModule {}

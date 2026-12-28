import { Component, OnInit } from '@angular/core';
import { ApiService, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { humanize, ORDER_STATUSES } from '../../core/constants';
import { Point } from './charts';
import { ADMIN_PAGES } from './pages';

interface Summary { ordersByStatus: Record<string, number>; last24Hours: { orders: number; value: number }; lowStock: number; pendingReturns: number; pendingRefunds: number; openTickets: number; customers: number; pendingSellers: number; }

@Component({
  template: `
    <h1>Overview</h1>
    <ng-container *ngIf="canSee; else links"><ng-container *ngIf="data as d; else wait">
      <section class="today"><div><span>Sales in the last 24 hours</span><strong>{{ d.last24Hours.value | money }}</strong><span>{{ d.last24Hours.orders }} {{ d.last24Hours.orders === 1 ? 'order' : 'orders' }}</span></div>
        <ul class="todo"><li *ngFor="let t of todo"><ng-container *ngIf="t.allowed; else plain"><a [routerLink]="t.url" [queryParams]="t.query"><b>{{ t.count }}</b> {{ t.label }}</a></ng-container><ng-template #plain><span><b>{{ t.count }}</b> {{ t.label }}</span></ng-template></li></ul></section>
      <section><h2>Orders by status</h2><app-bars [points]="points"></app-bars><p *ngIf="!points.length">No orders yet.</p></section></ng-container></ng-container>
    <ng-template #links><div class="quick"><a *ngFor="let p of pages" [routerLink]="'/admin/' + p.path"><app-icon [name]="p.icon"></app-icon> {{ p.label }}</a></div></ng-template>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template>`,
})
export class AdminOverviewComponent implements OnInit {
  readonly canSee = this.auth.can('dashboard.view');
  readonly pages = ADMIN_PAGES.filter((p) => p.path && this.auth.can(...p.can));
  data?: Summary;
  points: Point[] = [];
  todo: { label: string; count: number; url: string; query: object; allowed: boolean }[] = [];
  error = '';
  constructor(private api: ApiService, private auth: AuthService) {}
  ngOnInit(): void { if (this.canSee) this.load(); }
  load(): void {
    this.error = '';
    this.api.get<Summary>('/admin/dashboard').subscribe({
      next: (d) => {
        this.data = d;
        this.points = ORDER_STATUSES.filter((s) => d.ordersByStatus[s]).map((s) => ({ label: humanize(s), value: d.ordersByStatus[s] }));
        const item = (count: number, label: string, path: string, query = {}) => ({ count, label, url: `/admin/${path}`, query, allowed: this.pages.some((p) => p.path === path) });
        this.todo = [
          item(d.ordersByStatus['placed'] ?? 0, 'orders to confirm', 'orders', { status: 'placed' }), item(d.pendingReturns, 'returns to review', 'returns', { status: 'requested' }), item(d.pendingRefunds, 'refunds to approve', 'refunds', { status: 'requested' }),
          item(d.pendingSellers, 'seller applications', 'sellers', { status: 'pending' }), item(d.openTickets, 'open support tickets', 'tickets'), item(d.lowStock, 'stock records running low', 'inventory', { lowStock: true }), item(d.customers, 'registered customers', 'users', { role: 'user' }),
        ];
      },
      error: (e) => (this.error = errorMessage(e)),
    });
  }
}

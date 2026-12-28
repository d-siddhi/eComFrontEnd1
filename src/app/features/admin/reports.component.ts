import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { BehaviorSubject, combineLatest, Observable, of } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { ApiService, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { humanize, ORDER_STATUSES, Permission, toOptions } from '../../core/constants';
import { FeedbackService } from '../../core/feedback.service';
import { Option } from '../../core/models';
import { Point } from './charts';
import { ResourcesService } from './resources.service';

interface Column { key: string; label: string; money?: boolean; num?: boolean; }
interface Kind { id: string; label: string; can: Permission; filters: string[]; columns: Column[]; }
const KINDS: Kind[] = [
  { id: 'sales', label: 'Sales', can: 'reports.sales', filters: ['dates', 'product', 'category', 'status'], columns: [{ key: 'date', label: 'Date' }, { key: 'orders', label: 'Orders', num: true }, { key: 'units', label: 'Units', num: true }, { key: 'discounts', label: 'Discounts', money: true }, { key: 'tax', label: 'Tax', money: true }, { key: 'shipping', label: 'Delivery', money: true }, { key: 'revenue', label: 'Revenue', money: true }] },
  { id: 'orders', label: 'Orders', can: 'reports.orders', filters: ['dates', 'product', 'category', 'status'], columns: [{ key: 'status', label: 'Status' }, { key: 'paymentStatus', label: 'Payment' }, { key: 'paymentMethod', label: 'Method' }, { key: 'orders', label: 'Orders', num: true }, { key: 'value', label: 'Value', money: true }] },
  { id: 'payments', label: 'Payments', can: 'reports.payments', filters: ['dates'], columns: [{ key: 'method', label: 'Method' }, { key: 'provider', label: 'Provider' }, { key: 'status', label: 'Status' }, { key: 'count', label: 'Payments', num: true }, { key: 'amount', label: 'Amount', money: true }, { key: 'refunded', label: 'Refunded', money: true }] },
  { id: 'returns', label: 'Returns', can: 'reports.returns', filters: ['dates'], columns: [{ key: 'status', label: 'Status' }, { key: 'type', label: 'Type' }, { key: 'count', label: 'Returns', num: true }] },
  { id: 'inventory', label: 'Inventory', can: 'reports.inventory', filters: ['product', 'category'], columns: [{ key: 'name', label: 'Product' }, { key: 'sku', label: 'SKU' }, { key: 'options', label: 'Option' }, { key: 'onHand', label: 'On hand', num: true }, { key: 'reserved', label: 'Reserved', num: true }, { key: 'available', label: 'Available', num: true }, { key: 'retailValue', label: 'Retail value', money: true }] },
];

@Component({
  template: `
    <div class="section-head"><h1>Reports</h1><button type="button" class="btn" [disabled]="!report?.rows?.length || exporting" (click)="download()">Download CSV</button></div>
    <nav class="tabs" aria-label="Report"><a *ngFor="let k of kinds" [routerLink]="[]" [queryParams]="{ report: k.id, from: params['from'], to: params['to'] }" [class.active]="k === kind" [attr.aria-current]="k === kind ? 'page' : null">{{ k.label }}</a></nav>
    <div class="filter-bar"><ng-container *ngIf="uses('dates')"><label>From<input type="date" [ngModel]="params['from'] || ''" (ngModelChange)="set('from', $event)" /></label><label>To<input type="date" [ngModel]="params['to'] || ''" (ngModelChange)="set('to', $event)" /></label></ng-container>
      <label *ngIf="uses('category')">Category<select [ngModel]="params['category'] || ''" (ngModelChange)="set('category', $event)"><option value="">All</option><option *ngFor="let c of categories | async" [value]="c.value">{{ c.label }}</option></select></label>
      <label *ngIf="uses('status')">Order status<select [ngModel]="params['status'] || ''" (ngModelChange)="set('status', $event)"><option value="">All</option><option *ngFor="let s of statuses" [value]="s.value">{{ s.label }}</option></select></label>
      <div *ngIf="uses('product')" class="picker-filter"><span>Product</span><app-picker [single]="true" label="Product" [search]="resources.findProducts" [resolve]="resources.productName" [ngModel]="params['product'] || null" (ngModelChange)="set('product', $event)"></app-picker></div></div>
    <ng-container *ngIf="report && !error; else wait"><dl class="figures" [class.busy]="busy"><div *ngFor="let f of figures"><dt>{{ f.label }}</dt><dd>{{ f.money ? (f.value | money: report.summary.currency) : (f.value | number) }}</dd></div></dl>
      <app-empty *ngIf="!report.rows.length" icon="chart" title="No data for these filters"></app-empty>
      <ng-container *ngIf="report.rows.length">
        <section *ngIf="kind.id === 'sales'"><h2>Revenue by {{ monthly ? 'month' : 'day' }}</h2><app-columns [points]="series" [money]="true" [title]="'Revenue by ' + (monthly ? 'month' : 'day')"></app-columns></section>
        <section *ngIf="ranking.length"><h2>{{ kind.id === 'sales' ? 'Top products by revenue' : 'Reasons for returning, in units' }}</h2><app-bars [points]="ranking" [money]="kind.id === 'sales'"></app-bars></section>
        <div class="table-wrap"><table><thead><tr><th *ngFor="let c of kind.columns" [class.num]="c.num || c.money">{{ c.label }}</th></tr></thead><tbody><tr *ngFor="let row of report.rows"><td *ngFor="let c of kind.columns" [class.num]="c.num || c.money">{{ c.money ? (row[c.key] | money: report.summary.currency) : show(c.key, row) }}<app-status *ngIf="c.key === 'available' && row.lowStock" value="low_stock"></app-status></td></tr></tbody></table></div></ng-container></ng-container>
    <ng-template #wait><app-loader [error]="error" (retry)="reload.next()"></app-loader></ng-template>`,
})
export class ReportsComponent implements OnInit {
  readonly kinds = KINDS.filter((k) => this.auth.can(k.can));
  readonly statuses = toOptions(ORDER_STATUSES);
  readonly categories: Observable<Option[]> = this.resources.categories().pipe(catchError(() => of([])));
  readonly reload = new BehaviorSubject<void>(undefined);
  kind = this.kinds[0];
  params: Params = {};
  report?: { summary: any; rows: any[] };
  figures: { label: string; value: number; money?: boolean }[] = [];
  series: Point[] = [];
  ranking: Point[] = [];
  monthly = false;
  busy = false;
  exporting = false;
  error = '';
  constructor(public resources: ResourcesService, private api: ApiService, private auth: AuthService, private route: ActivatedRoute, private router: Router, private feedback: FeedbackService) {}

  ngOnInit(): void {
    combineLatest([this.route.queryParams, this.reload]).pipe(switchMap(([p]) => {
      const kind = this.kinds.find((k) => k.id === p['report']) ?? this.kinds[0];
      if (kind !== this.kind) this.report = undefined;
      this.kind = kind;
      this.params = p;
      this.busy = true;
      this.error = '';
      return this.api.get<{ summary: any; rows: any[] }>(`/admin/reports/${kind.id}`, this.query()).pipe(catchError((e) => { this.error = errorMessage(e); return of(undefined); }));
    })).subscribe((r) => { this.busy = false; if (r) this.present(r); });
  }
  uses(f: string): boolean { return this.kind.filters.includes(f); }
  set(key: string, value: any): void { this.router.navigate([], { relativeTo: this.route, queryParams: { [key]: value || null }, queryParamsHandling: 'merge' }); }
  show(key: string, row: any): string { return ['status', 'paymentStatus', 'type'].includes(key) ? humanize(row[key]) : key === 'paymentMethod' || key === 'method' ? (row[key] === 'cod' ? 'Cash on delivery' : 'Online') : row[key]; }
  download(): void {
    this.exporting = true;
    this.api.download(`/admin/reports/${this.kind.id}`, { ...this.query(), format: 'csv' }).subscribe({
      next: (blob) => { this.exporting = false; const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${this.kind.id}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); },
      error: () => { this.exporting = false; this.feedback.error('The report could not be downloaded. Please try again.'); },
    });
  }
  private query(): Params { const { report, ...rest } = this.params; return rest; }
  private present(r: { summary: any; rows: any[] }): void {
    this.report = r;
    const s = r.summary;
    const all: Record<string, { label: string; value: number; money?: boolean }[]> = {
      sales: [{ label: 'Revenue', value: s.revenue, money: true }, { label: 'After refunds', value: s.netRevenue, money: true }, { label: 'Orders', value: s.orders }, { label: 'Units', value: s.units }, { label: 'Discounts', value: s.discounts, money: true }, { label: 'Tax', value: s.tax, money: true }],
      orders: [{ label: 'Orders', value: s.orders }, { label: 'Value', value: s.value, money: true }], payments: [{ label: 'Collected', value: s.collected, money: true }, { label: 'Refunded', value: s.refunded, money: true }],
      returns: (s.refunds ?? []).map((x: any) => ({ label: `Refunds: ${humanize(x.status).toLowerCase()}`, value: x.amount, money: true })), inventory: [{ label: 'Stock records', value: s.items }, { label: 'Units on hand', value: s.unitsOnHand }, { label: 'Running low', value: s.lowStock }, { label: 'Retail value', value: s.retailValue, money: true }],
    };
    this.figures = all[this.kind.id].filter((f) => f.value !== undefined && f.value !== null);
    this.series = this.kind.id === 'sales' ? this.fill(r.rows) : [];
    this.ranking = this.kind.id === 'sales' ? s.topProducts.map((p: any) => ({ label: p.name, value: p.revenue, note: `${p.units} sold` })) : this.kind.id === 'returns' ? s.reasons.map((x: any) => ({ label: humanize(x.reason), value: x.units })) : [];
  }
  /** Days without sales are missing from the report, so add them as zero. Long periods are shown by month. */
  private fill(rows: any[]): Point[] {
    if (!rows.length) return [];
    const byDay = new Map<string, any>(rows.map((x) => [x.date, x]));
    const start = Date.parse(this.params['from'] ?? rows[0].date);
    const end = Date.parse(this.params['to'] && Date.parse(this.params['to']) < Date.now() ? this.params['to'] : rows[rows.length - 1].date);
    const days = Array.from({ length: Math.round((end - start) / 86400000) + 1 }, (_, i) => new Date(start + i * 86400000).toISOString().slice(0, 10));
    this.monthly = days.length > 62;
    const text = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(new Date(d));
    if (!this.monthly) return days.map((d) => ({ label: text(d, { day: 'numeric', month: 'short' }), value: byDay.get(d)?.revenue ?? 0, note: `${byDay.get(d)?.orders ?? 0} orders` }));
    const months = new Map<string, { value: number; orders: number }>();
    days.forEach((d) => { const m = months.get(d.slice(0, 7)) ?? { value: 0, orders: 0 }; m.value += byDay.get(d)?.revenue ?? 0; m.orders += byDay.get(d)?.orders ?? 0; months.set(d.slice(0, 7), m); });
    return [...months].map(([m, x]) => ({ label: text(`${m}-01`, { month: 'short', year: '2-digit' }), value: x.value, note: `${x.orders} orders` }));
  }
}

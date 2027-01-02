import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { BehaviorSubject, combineLatest, forkJoin, of } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { ApiService, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Point, Series } from './charts';
import { ADMIN_PAGES } from './pages';

interface Totals { orders: number; sales: number; averageOrder: number; accounts: number; cancelled: number; }
interface Day { date: string; orders: number; sales: number; cancelled: number; accounts: number; sellers: number; buyers: number; }
export interface Analytics {
  days: number; currency: string; totals: Totals; previous: Totals; series: Day[]; previousSales: number[]; ordersByStatus: Record<string, number>;
  people: { accounts: number; users: number; buyers: number; sellers: number; delivery: number; staff: number; pendingSellers: number };
  products: number; stock: { ok: number; low: number; out: number };
  topProducts: { product: string; name: string; units: number; sales: number }[];
  topSellers: { seller: string; shopName: string; orders: number; sales: number }[];
  topCategories: { name: string; sales: number }[];
  latestOrders: { _id: string; orderNumber: string; customer?: string; total: number; status: string; createdAt: string }[];
}
export interface Waiting { ordersByStatus: Record<string, number>; pendingReturns: number; pendingRefunds: number; openTickets: number; pendingSellers: number; }
interface Signal { badge: string; text: string; tone: 'good' | 'bad' | ''; }
interface Kpi { label: string; icon: string; color: string; value: number; kind: 'money' | 'count' | 'percent'; before: number; signal: Signal; trend: number[]; }

const PERIODS = [7, 30, 90];
/** Checked to stay distinct for colour-blind readers. A kind of person or order keeps its colour everywhere. */
const C = { blue: '#257de0', orange: '#f47230', aqua: '#00b894', yellow: '#f2a600', violet: '#8b5cf6', green: '#0b9a5b', pink: '#d6336c' };
const STAGES = [
  { label: 'To prepare', color: C.yellow, statuses: ['placed', 'confirmed', 'processing', 'packed'] }, { label: 'On the way', color: C.blue, statuses: ['shipped', 'out_for_delivery'] },
  { label: 'Delivered', color: C.green, statuses: ['delivered'] }, { label: 'Returned', color: C.violet, statuses: ['returned'] }, { label: 'Cancelled', color: C.pink, statuses: ['cancelled'] },
];
const dayLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Long periods are drawn in steps of a few days, because 90 separate days are hard to read. */
const stepFor = (days: number) => (days > 30 ? 5 : 1);
const inSteps = <T>(list: T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Tells whether a number moved the right way. The words say it too, so colour is never the only sign. */
export function signal(now: number, before: number, { points = false, lowerIsBetter = false } = {}): Signal {
  if (!points && !before) return { badge: now ? 'New' : 'None', text: 'Nothing to compare yet', tone: '' };
  const moved = points ? Math.round((now - before) * 10) / 10 : Math.round(((now - before) / before) * 100);
  if (!moved) return { badge: '● Same', text: 'Steady', tone: '' };
  const good = moved > 0 !== lowerIsBetter;
  return { badge: `${moved > 0 ? '▲' : '▼'} ${Math.abs(moved)}${points ? ' points' : '%'}`, text: good ? 'Improving' : 'Needs a look', tone: good ? 'good' : 'bad' };
}

@Component({
  template: `
    <div class="section-head"><h1>Dashboard</h1><nav class="periods" aria-label="Period"><a *ngFor="let p of periods" [routerLink]="[]" [queryParams]="{ days: p }" [class.active]="p === days" [attr.aria-current]="p === days ? 'true' : null">Last {{ p }} days</a></nav></div>
    <div class="dash" *ngIf="data && !error; else wait" [class.busy]="busy"><ng-container *ngIf="data as d">
      <dl class="tiles"><div *ngFor="let k of kpis" [style.--tint]="k.color"><dt><app-icon [name]="k.icon"></app-icon>{{ k.label }}</dt>
        <dd class="value">{{ show(k, k.value) }}</dd><dd class="change"><span class="signal" [attr.data-tone]="k.signal.tone">{{ k.signal.badge }}</span><span>{{ k.signal.text }}</span><small class="muted">{{ show(k, k.before) }} in the {{ d.days }} days before</small></dd><app-spark [values]="k.trend" [color]="k.color"></app-spark></div></dl>

      <section class="attention"><h2>Needs your attention</h2><ul class="waiting"><li *ngFor="let w of waiting"><a *ngIf="open(w.path); else plain" [routerLink]="'/admin/' + w.path" [queryParams]="w.query" [attr.data-tone]="w.tone"><b>{{ w.count | number }}</b>{{ w.label }}</a><ng-template #plain><span [attr.data-tone]="w.tone"><b>{{ w.count | number }}</b>{{ w.label }}</span></ng-template></li>
        <li *ngIf="!waiting.length"><span data-tone="clear">Nothing is waiting. All caught up.</span></li></ul></section>

      <div class="panels lead">
        <section><h2>Sales {{ per }}</h2><app-trend [points]="sales" [before]="salesBefore" [color]="C.blue" [now]="'Last ' + d.days + ' days'" [then]="d.days + ' days before'" [title]="'Sales ' + per + ', compared with the days before'"></app-trend></section>
        <section><h2>Where the orders are</h2><app-donut [points]="stages" title="Orders by stage" unit="orders"></app-donut></section>
      </div>

      <div class="panels">
        <section><h2>Orders {{ per }}</h2><app-columns [width]="520" [points]="orders" [color]="C.violet" [title]="'Orders ' + per"></app-columns></section>
        <section><div class="section-head"><h2>Latest orders</h2><a *ngIf="open('orders')" routerLink="/admin/orders">All orders</a></div>
          <div class="table-wrap" *ngIf="d.latestOrders.length; else noOrders"><table><thead><tr><th>Order</th><th>Customer</th><th>Status</th><th class="num">Total</th></tr></thead>
            <tbody><tr *ngFor="let o of d.latestOrders"><td><a *ngIf="open('orders'); else number" [routerLink]="['/admin/orders', o._id]">{{ o.orderNumber }}</a><ng-template #number>{{ o.orderNumber }}</ng-template></td><td>{{ o.customer }}</td><td><app-status [value]="o.status"></app-status></td><td class="num">{{ o.total | money: d.currency }}</td></tr></tbody></table></div>
          <ng-template #noOrders><p>No orders yet.</p></ng-template></section>
      </div>

      <div class="panels">
        <section><div class="section-head"><h2>People on the platform</h2><a *ngIf="open('users')" routerLink="/admin/users">All users</a></div>
          <app-bars [points]="people"></app-bars><p class="muted">{{ d.people.accounts | number }} accounts in total. Someone with two roles is counted in both.</p></section>
        <section><h2>New accounts {{ per }}</h2><app-stack [series]="joined" [labels]="labels" [title]="'New accounts ' + per + ' by kind'"></app-stack></section>
      </div>

      <div class="panels">
        <section><h2>Sales by category</h2><app-bars [points]="categories" [money]="true"></app-bars><p *ngIf="!categories.length">No sales in this period.</p></section>
        <section><div class="section-head"><h2>Stock</h2><a *ngIf="open('inventory')" routerLink="/admin/inventory" [queryParams]="{ lowStock: true }">Low stock</a></div>
          <div class="split" aria-hidden="true"><ng-container *ngFor="let s of stock"><span *ngIf="s.value" [attr.data-tone]="s.tone" [style.flex-grow]="s.value"></span></ng-container></div>
          <dl class="split-key"><div *ngFor="let s of stock"><dt><i [attr.data-tone]="s.tone"></i>{{ s.label }}</dt><dd>{{ s.value | number }}</dd></div></dl>
          <p class="muted">{{ d.products | number }} products on sale. Each size or colour is counted on its own.</p></section>
      </div>

      <div class="panels">
        <section><h2>Best-selling products</h2><div class="table-wrap" *ngIf="d.topProducts.length; else noSales"><table><thead><tr><th>Product</th><th class="num">Sold</th><th class="num">Sales</th></tr></thead>
          <tbody><tr *ngFor="let p of d.topProducts"><td><a *ngIf="open('products'); else name" class="clamp" [title]="p.name" [routerLink]="['/admin/products', p.product]">{{ p.name }}</a><ng-template #name><span class="clamp" [title]="p.name">{{ p.name }}</span></ng-template></td><td class="num">{{ p.units | number }}</td><td class="num">{{ p.sales | money: d.currency }}</td></tr></tbody></table></div></section>
        <section><h2>Top sellers</h2><div class="table-wrap" *ngIf="d.topSellers.length; else noSales"><table><thead><tr><th>Shop</th><th class="num">Orders</th><th class="num">Sales</th></tr></thead>
          <tbody><tr *ngFor="let s of d.topSellers"><td>{{ s.shopName }}</td><td class="num">{{ s.orders | number }}</td><td class="num">{{ s.sales | money: d.currency }}</td></tr></tbody></table></div></section>
        <ng-template #noSales><p>No sales in this period.</p></ng-template>
      </div>

      <details><summary>Show the daily numbers in a table</summary><div class="table-wrap"><table><thead><tr><th>Date</th><th class="num">Orders</th><th class="num">Sales</th><th class="num">Cancelled</th><th class="num">New accounts</th></tr></thead>
        <tbody><tr *ngFor="let x of newestFirst"><td>{{ x.date | date: 'd MMM y' }}</td><td class="num">{{ x.orders }}</td><td class="num">{{ x.sales | money: d.currency }}</td><td class="num">{{ x.cancelled }}</td><td class="num">{{ x.accounts }}</td></tr></tbody></table></div></details>
      <p class="muted">Cancelled orders are not counted in sales, orders or average order.</p></ng-container></div>
    <ng-template #wait><app-loader [error]="error" (retry)="reload.next()"></app-loader></ng-template>`,
})
export class DashboardComponent implements OnInit {
  readonly C = C;
  readonly periods = PERIODS;
  readonly reload = new BehaviorSubject<void>(undefined);
  days = 30;
  data?: Analytics;
  busy = false;
  error = '';
  kpis: Kpi[] = [];
  waiting: { count: number; label: string; path: string; query: object; tone: string }[] = [];
  labels: string[] = [];
  per = '';
  sales: Point[] = [];
  salesBefore: number[] = [];
  orders: Point[] = [];
  joined: Series[] = [];
  stages: Point[] = [];
  people: Point[] = [];
  categories: Point[] = [];
  stock: { label: string; value: number; tone: string }[] = [];
  newestFirst: Day[] = [];
  private readonly number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
  constructor(private api: ApiService, private auth: AuthService, private route: ActivatedRoute) {}

  ngOnInit(): void {
    combineLatest([this.route.queryParams, this.reload]).pipe(switchMap(([q]) => {
      this.days = PERIODS.find((p) => p === Number(q['days'])) ?? 30;
      this.busy = true;
      this.error = '';
      return forkJoin([this.api.get<Analytics>('/admin/dashboard/analytics', { days: this.days }), this.api.get<Waiting>('/admin/dashboard')]).pipe(catchError((e) => { this.error = errorMessage(e); return of(undefined); }));
    })).subscribe((r) => { this.busy = false; if (r) this.present(...r); });
  }
  /** Links are shown only for pages this person may open. */
  open(path: string): boolean { return ADMIN_PAGES.some((p) => p.path === path && this.auth.can(...p.can)); }
  show(k: Kpi, value: number): string {
    if (k.kind === 'money') return new Intl.NumberFormat('en-IN', { style: 'currency', currency: this.data!.currency, maximumFractionDigits: 0 }).format(value);
    return this.number.format(value) + (k.kind === 'percent' ? '%' : '');
  }

  private present(d: Analytics, w: Waiting): void {
    this.data = d;
    const [now, before] = [d.totals, d.previous];
    const cancelRate = (t: { orders: number; cancelled: number }) => (t.orders + t.cancelled ? (t.cancelled / (t.orders + t.cancelled)) * 100 : 0);
    const kpi = (label: string, icon: string, color: string, kind: Kpi['kind'], key: keyof Totals, trend: number[]): Kpi => ({ label, icon, color, kind, value: now[key], before: before[key], signal: signal(now[key], before[key]), trend });
    const size = stepFor(d.days);
    const sum = (list: number[]) => list.reduce((t, x) => t + x, 0);
    const steps = inSteps(d.series, size).map((g) => {
      const of = (key: 'orders' | 'sales' | 'cancelled' | 'accounts' | 'sellers' | 'buyers') => sum(g.map((x) => x[key]));
      return { from: g[0].date, to: g[g.length - 1].date, orders: of('orders'), sales: of('sales'), cancelled: of('cancelled'), accounts: of('accounts'), sellers: of('sellers'), buyers: of('buyers') };
    });
    const each = (pick: (x: typeof steps[0]) => number) => steps.map(pick);
    this.kpis = [
      kpi('Sales', 'card', C.blue, 'money', 'sales', each((x) => x.sales)), kpi('Orders', 'box', C.violet, 'count', 'orders', each((x) => x.orders)),
      kpi('Average order', 'tag', C.aqua, 'money', 'averageOrder', each((x) => (x.orders ? x.sales / x.orders : 0))), kpi('New accounts', 'users', C.orange, 'count', 'accounts', each((x) => x.accounts)),
      { label: 'Cancelled', icon: 'undo', color: C.pink, kind: 'percent', value: cancelRate(now), before: cancelRate(before), trend: each(cancelRate), signal: before.orders + before.cancelled ? signal(cancelRate(now), cancelRate(before), { points: true, lowerIsBetter: true }) : signal(now.cancelled, 0) },
    ];
    const item = (count: number, one: string, many: string, path: string, query = {}, tone = '') => ({ count, label: count === 1 ? one : many, path, query, tone });
    this.waiting = [
      item(w.ordersByStatus['placed'] ?? 0, 'order to confirm', 'orders to confirm', 'orders', { status: 'placed' }), item(w.pendingReturns, 'return to review', 'returns to review', 'returns'),
      item(w.pendingRefunds, 'refund to approve', 'refunds to approve', 'refunds', { status: 'requested' }), item(w.pendingSellers, 'seller application', 'seller applications', 'sellers', { status: 'pending' }),
      item(w.openTickets, 'open support ticket', 'open support tickets', 'tickets'), item(d.stock.out, 'item out of stock', 'items out of stock', 'inventory', { lowStock: true }, 'bad'), item(d.stock.low, 'item running low', 'items running low', 'inventory', { lowStock: true }),
    ].filter((x) => x.count);

    this.per = size > 1 ? `every ${size} days` : 'per day';
    this.labels = steps.map((x) => dayLabel.format(new Date(x.from)));
    const until = (to: string) => (size > 1 ? `to ${dayLabel.format(new Date(to))}` : '');
    this.sales = steps.map((x, i) => ({ label: this.labels[i], note: until(x.to) && `${this.labels[i]} ${until(x.to)}`, value: x.sales }));
    this.salesBefore = inSteps(d.previousSales, size).map(sum);
    this.orders = steps.map((x, i) => ({ label: this.labels[i], note: size > 1 ? `${size} days` : '', value: x.orders }));
    this.joined = [{ name: 'Buyers', color: C.blue, values: each((x) => x.buyers) }, { name: 'Sellers', color: C.orange, values: each((x) => x.sellers) }, { name: 'Users only', color: C.aqua, values: each((x) => x.accounts - x.buyers - x.sellers) }];
    this.newestFirst = [...d.series].reverse();
    this.stages = STAGES.map((s) => ({ label: s.label, color: s.color, value: s.statuses.reduce((t, x) => t + (d.ordersByStatus[x] ?? 0), 0) }));
    const p = d.people;
    this.people = [{ label: 'Buyers', value: p.buyers, color: C.blue }, { label: 'Sellers', value: p.sellers, color: C.orange }, { label: 'Users only', value: p.users, color: C.aqua, note: 'not buying or selling' }, { label: 'Delivery partners', value: p.delivery, color: C.yellow }, { label: 'Staff', value: p.staff, color: C.violet }];
    this.categories = d.topCategories.map((c, i) => ({ label: c.name, value: c.sales, color: [C.blue, C.orange, C.aqua, C.yellow, C.violet][i] }));
    this.stock = [{ label: 'In stock', value: d.stock.ok, tone: 'good' }, { label: 'Running low', value: d.stock.low, tone: 'warn' }, { label: 'Out of stock', value: d.stock.out, tone: 'bad' }];
  }
}

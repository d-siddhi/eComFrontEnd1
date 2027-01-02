import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { AuthService } from '../../core/auth.service';
import { SharedModule } from '../../shared/shared.module';
import { BarsComponent, ColumnsComponent, DonutComponent, SparkComponent, StackComponent, TrendComponent } from './charts';
import { Analytics, DashboardComponent, signal, Waiting } from './dashboard.component';

const analytics: Analytics = {
  days: 30, currency: 'INR', totals: { orders: 3, sales: 1500, averageOrder: 500, accounts: 4, cancelled: 1 }, previous: { orders: 2, sales: 3000, averageOrder: 1500, accounts: 0, cancelled: 0 },
  series: [{ date: '2026-12-31', orders: 1, sales: 500, cancelled: 0, accounts: 4, sellers: 1, buyers: 2 }, { date: '2027-01-01', orders: 2, sales: 1000, cancelled: 1, accounts: 0, sellers: 0, buyers: 0 }], previousSales: [1000, 2000],
  ordersByStatus: { delivered: 1, placed: 2, cancelled: 1 }, people: { accounts: 9, users: 1, buyers: 5, sellers: 2, delivery: 1, staff: 1, pendingSellers: 1 },
  products: 12, stock: { ok: 10, low: 2, out: 0 }, topProducts: [{ product: 'p1', name: 'Blue kurta', units: 3, sales: 1500 }],
  topSellers: [{ seller: 's1', shopName: 'Asha Crafts', orders: 3, sales: 1500 }], topCategories: [{ name: 'Fashion', sales: 1500 }],
  latestOrders: [{ _id: 'o1', orderNumber: 'ORD-1', customer: 'Asha', total: 500, status: 'placed', createdAt: '2027-01-01T05:00:00Z' }],
};
const waiting: Waiting = { ordersByStatus: { placed: 2 }, pendingReturns: 0, pendingRefunds: 0, openTickets: 1, pendingSellers: 1 };

describe('admin dashboard', () => {
  let page: ComponentFixture<DashboardComponent>;
  let http: HttpTestingController;
  let allowed: string[];
  const el = (): HTMLElement => page.nativeElement;
  const answer = () => { http.expectOne('/api/admin/dashboard/analytics?days=30').flush({ data: analytics }); http.expectOne('/api/admin/dashboard').flush({ data: waiting }); page.detectChanges(); };
  beforeEach(() => {
    allowed = ['dashboard.view', 'orders.view'];
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, RouterTestingModule, SharedModule], declarations: [DashboardComponent, BarsComponent, ColumnsComponent, DonutComponent, SparkComponent, StackComponent, TrendComponent],
      providers: [{ provide: AuthService, useValue: { can: (...p: string[]) => p.some((x) => allowed.includes(x)) } }],
    });
    http = TestBed.inject(HttpTestingController);
    page = TestBed.createComponent(DashboardComponent);
    page.detectChanges();
  });
  afterEach(() => http.verify());

  it('shows the numbers and links only to pages this person may open', () => {
    answer();
    const tiles = Array.from(el().querySelectorAll('.tiles > div')).map((t) => t.textContent);
    expect(tiles[0]).toContain('₹1,500');
    expect(tiles[0]).toContain('▼ 50%Needs a look');
    expect(tiles[4]).toContain('25%▲ 25 pointsNeeds a look');
    expect(Array.from(el().querySelectorAll('.waiting li')).map((x) => x.textContent!.trim())).toEqual(['2orders to confirm', '1seller application', '1open support ticket', '2items running low']);
    expect(Array.from(el().querySelectorAll('.donut dl > div')).map((x) => x.textContent)).toEqual(['To prepare250%', 'On the way00%', 'Delivered125%', 'Returned00%', 'Cancelled125%']);
    expect(el().querySelectorAll('app-stack path').length).toBe(3);
    expect(el().querySelector('details tbody tr')?.textContent).toContain('1 Jan 2027');
    const links = Array.from(el().querySelectorAll('.dash a')).map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/admin/orders?status=placed', '/admin/orders', '/admin/orders/o1']);
  });

  it('draws 90 days in steps of 5 days without losing any', () => {
    const series = Array.from({ length: 90 }, (_, i) => ({ ...analytics.series[0], date: new Date(Date.UTC(2026, 9, 4 + i)).toISOString().slice(0, 10), sales: 10 }));
    http.expectOne('/api/admin/dashboard/analytics?days=30').flush({ data: { ...analytics, days: 90, series, previousSales: Array(90).fill(1) } });
    http.expectOne('/api/admin/dashboard').flush({ data: waiting });
    expect(page.componentInstance.sales.map((x) => x.value)).toEqual(Array(18).fill(50));
    expect(page.componentInstance.salesBefore).toEqual(Array(18).fill(5));
    expect(page.componentInstance.newestFirst.length).toBe(90);
  });

  it('offers a retry when the numbers cannot be loaded', () => {
    http.expectOne('/api/admin/dashboard');
    http.expectOne('/api/admin/dashboard/analytics?days=30').flush({}, { status: 500, statusText: 'x' });
    page.detectChanges();
    expect(el().querySelector('.dash')).toBeNull();
    el().querySelector<HTMLButtonElement>('app-loader button')!.click();
    answer();
    expect(el().querySelector('.dash')).not.toBeNull();
  });
});

describe('dashboard signals', () => {
  it('says whether a change is good', () => {
    expect(signal(15, 10)).toEqual({ badge: '▲ 50%', text: 'Improving', tone: 'good' });
    expect(signal(5, 10).tone).toBe('bad');
    expect(signal(4, 6.5, { points: true, lowerIsBetter: true })).toEqual({ badge: '▼ 2.5 points', text: 'Improving', tone: 'good' });
    expect(signal(5, 0)).toEqual({ badge: 'New', text: 'Nothing to compare yet', tone: '' });
    expect(signal(10, 10).text).toBe('Steady');
  });
});

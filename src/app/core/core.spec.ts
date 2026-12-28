import { HTTP_INTERCEPTORS } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { buildForm, Field, readForm } from '../shared/fields';
import { ApiService } from './api.service';
import { AuthInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { CartService } from './cart.service';
import { FeedbackService } from './feedback.service';
import { PermissionGuard } from './guards';

const user = { id: 'u1', firstName: 'Asha', lastName: '', email: 'asha@example.com', roles: ['order_manager'], permissions: ['admin.access', 'orders.view'], isEmailVerified: true };
const session = (accessToken: string) => ({ data: { user, accessToken } });

describe('session and cart', () => {
  let http: HttpTestingController;
  let api: ApiService;
  let auth: AuthService;
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule, RouterTestingModule], providers: [{ provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true }] });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(ApiService);
    auth = TestBed.inject(AuthService);
  });
  afterEach(() => { http.verify(); localStorage.clear(); });

  it('renews an expired token once for parallel requests and repeats them', () => {
    auth.login('a', 'b').subscribe();
    http.expectOne('/api/auth/login').flush(session('old'));
    const results: string[] = [];
    api.get<string>('/orders').subscribe((r) => results.push(r));
    api.get<string>('/cart').subscribe((r) => results.push(r));
    const expired = { success: false, error: { code: 'TOKEN_INVALID', message: 'expired' } };
    http.expectOne('/api/orders').flush(expired, { status: 401, statusText: 'x' });
    http.expectOne('/api/cart').flush(expired, { status: 401, statusText: 'x' });
    http.expectOne('/api/auth/refresh').flush(session('new'));
    for (const url of ['/api/orders', '/api/cart']) {
      const again = http.expectOne(url);
      expect(again.request.headers.get('Authorization')).toBe('Bearer new');
      again.flush({ data: url });
    }
    expect(results).toEqual(['/api/orders', '/api/cart']);
  });

  it('allows only what the server says this person may do, and follows changes', () => {
    expect(auth.can('orders.view')).toBeFalse();
    expect(auth.home).toBe('/');
    auth.login('a', 'b').subscribe();
    http.expectOne('/api/auth/login').flush(session('t'));
    expect(auth.can('orders.view')).toBeTrue();
    expect(auth.can('payments.manage')).toBeFalse();
    expect(auth.can('payments.manage', 'orders.view')).toBeTrue();
    expect(auth.home).toBe('/admin');
    auth.reload().subscribe();
    http.expectOne('/api/users/me').flush({ data: { ...user, roles: ['user', 'seller'], permissions: ['products.own'] } });
    expect(auth.can('orders.view')).toBeFalse();
    expect(auth.home).toBe('/seller');
    auth.update({ permissions: ['deliveries.own'] });
    expect(auth.home).toBe('/deliveries');
  });

  it('sends people without the permission away from a page', () => {
    const guard = TestBed.inject(PermissionGuard);
    const open = (data: object) => String(guard.canActivate({ data } as any, { url: '/admin/users' } as any));
    expect(open({ can: ['admin.access'] })).toBe('/auth/login?returnUrl=%2Fadmin%2Fusers');
    auth.login('a', 'b').subscribe();
    http.expectOne('/api/auth/login').flush(session('t'));
    expect(open({ can: ['orders.view'] })).toBe('true');
    expect(open({ can: ['users.manage'], otherwise: '/admin' })).toBe('/admin');
    expect(open({ can: ['deliveries.own'] })).toBe('/');
  });

  it('merges the visitor cart once, and a page opened meanwhile waits for it', () => {
    localStorage.setItem('haat.cart', JSON.stringify([{ product: 'p1', variant: null, quantity: 1 }]));
    auth.login('a', 'b').subscribe();
    http.expectOne('/api/auth/login').flush(session('t'));
    const cart = TestBed.inject(CartService);
    let items = -1;
    cart.watchSession();
    cart.load().subscribe((c) => (items = c.items.length));
    http.expectOne('/api/cart/merge').flush({ data: { items: [{ quantity: 1 }], skipped: [] } });
    expect(items).toBe(1);
    expect(localStorage.getItem('haat.cart')).toBeNull();
  });

  it('fills the cart from a past order and names what is missing', () => {
    const cart = TestBed.inject(CartService);
    const said: string[] = [];
    TestBed.inject(FeedbackService).toasts$.subscribe((t) => t.forEach((x) => said.push(x.text)));
    let added: boolean | undefined;
    cart.buyAgain('o1').subscribe((a) => (added = a));
    http.expectOne('/api/orders/o1/buy-again').flush({ data: { items: [{ quantity: 2 }], added: 1, skipped: [{ name: 'Lamp', message: 'Out of stock' }] } });
    expect(added).toBeTrue();
    expect(cart.cart$.value!.items.length).toBe(1);
    expect(said).toContain('Lamp was not added: Out of stock');
    cart.buyAgain('o2').subscribe((a) => (added = a));
    http.expectOne('/api/orders/o2/buy-again').flush({ data: { items: [{ quantity: 2 }], added: 0, skipped: [{ name: 'Lamp', message: 'Out of stock' }] } });
    expect(added).toBeFalse();
  });

  it('keeps a visitor out of the cart and adds their choice after sign-in', () => {
    const cart = TestBed.inject(CartService);
    cart.watchSession();
    cart.addAfterSignIn({ _id: 'p1' } as any, null, 1);
    cart.addAfterSignIn({ _id: 'p1' } as any, null, 3);
    expect(cart.cart$.value).toBeNull();
    http.expectNone('/api/cart');
    auth.login('a', 'b').subscribe();
    http.expectOne('/api/auth/login').flush(session('t'));
    const merge = http.expectOne('/api/cart/merge');
    expect(merge.request.body).toEqual({ items: [{ product: 'p1', variant: null, quantity: 3 }] });
    merge.flush({ data: { items: [{ quantity: 3 }], skipped: [] } });
    auth.clear();
    expect(cart.cart$.value).toBeNull();
  });
});

describe('field forms', () => {
  const fields: Field[] = [{ key: 'name', label: 'Name', required: true }, { key: 'limit', label: 'Limit', type: 'number', nullable: true }, { key: 'options', label: 'Options', type: 'attributes' }, { key: 'tags', label: 'Tags', type: 'tags' }];

  it('sends only changed values, and null for a cleared limit', () => {
    const original = { name: 'A', limit: 5, options: [{ name: 'Size', value: 'M' }], tags: ['x'] };
    const form = buildForm(fields, original);
    expect(readForm(fields, form, original)).toEqual({});
    form.patchValue({ limit: null, tags: 'x, y ,' });
    expect(readForm(fields, form, original)).toEqual({ limit: null, tags: ['x', 'y'] });
  });
  it('reads options and refuses badly written ones', () => {
    const form = buildForm(fields, undefined);
    form.patchValue({ name: 'A', options: 'Size: M\nColour: Blue: dark' });
    expect(form.valid).toBeTrue();
    expect(readForm(fields, form, undefined)).toEqual({ name: 'A', options: [{ name: 'Size', value: 'M' }, { name: 'Colour', value: 'Blue: dark' }] });
    form.patchValue({ options: 'just text' });
    expect(form.valid).toBeFalse();
  });
});

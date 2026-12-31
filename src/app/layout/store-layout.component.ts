import { Component, OnInit } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { CartService } from '../core/cart.service';
import { ROLES } from '../core/constants';
import { PhotosService } from '../core/photos.service';
import { FeedbackService } from '../core/feedback.service';
import { Category } from '../core/models';
import { canApply } from './account-layout.component';

@Component({
  selector: 'app-store-layout',
  template: `
    <a class="skip" href="#main" (click)="$event.preventDefault(); main.focus()">Skip to content</a>
    <header class="store-header">
      <div class="wrap bar">
        <button type="button" class="icon-btn only-small" (click)="menu = !menu" [attr.aria-expanded]="menu" aria-label="Menu"><app-icon [name]="menu ? 'close' : 'menu'"></app-icon></button>
        <a class="wordmark" routerLink="/" [attr.aria-label]="storeName"><app-logo></app-logo></a>
        <form class="search" role="search" (ngSubmit)="search()">
          <select name="in" [(ngModel)]="category" aria-label="Search in"><option value="">All</option><option *ngFor="let c of categories" [value]="c.slug">{{ c.name }}</option></select>
          <input type="search" name="q" [(ngModel)]="q" placeholder="Search for products, brands and more" aria-label="Search products" />
          <button aria-label="Search"><app-icon name="search" [size]="22"></app-icon></button>
        </form>
        <nav class="header-links" aria-label="Your account">
          <a *ngFor="let w of work" [routerLink]="w.url"><app-icon [name]="w.icon"></app-icon><span>{{ w.label }}</span></a>
          <div class="account-menu">
            <a [routerLink]="(auth.user$ | async) ? '/profile' : '/auth/login'"><app-icon name="user"></app-icon><span>{{ auth.user?.firstName || 'Sign in' }}</span></a>
            <div class="menu-panel">
              <a *ngIf="!auth.user" class="btn primary" routerLink="/auth/login">Sign in</a>
              <p *ngIf="!auth.user">New here? <a routerLink="/auth/register">Create an account</a></p>
              <p class="muted" *ngIf="auth.user">{{ roles }}</p>
              <a class="item" *ngFor="let l of accountLinks" [routerLink]="l.url"><app-icon [name]="l.icon" [size]="18"></app-icon>{{ l.label }}</a>
              <button type="button" class="item" *ngIf="auth.user" (click)="signOut()"><app-icon name="right" [size]="18"></app-icon>Sign out</button>
            </div>
          </div>
          <a routerLink="/orders" class="wide-only" *ngIf="showsOrders"><app-icon name="box"></app-icon><span>Orders</span></a>
          <a routerLink="/wishlist"><app-icon name="heart"></app-icon><span>Wishlist</span></a>
          <a routerLink="/cart" class="cart-link"><app-icon name="cart" [size]="24"></app-icon><b *ngIf="cart.count$ | async as n" [attr.aria-label]="n + ' items in cart'">{{ n }}</b><span>Cart</span></a>
        </nav>
      </div>
      <nav class="categories" [class.open]="menu" aria-label="Categories"><div class="wrap">
        <a routerLink="/categories" routerLinkActive="active"><app-icon name="menu" [size]="18"></app-icon>All categories</a>
        <a routerLink="/products" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">All products</a>
        <a *ngFor="let c of categories" routerLink="/products" [queryParams]="{ category: c.slug }" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">{{ c.name }}</a>
      </div></nav>
    </header>
    <main id="main" tabindex="-1" #main><router-outlet></router-outlet></main>
    <footer class="store-footer">
      <button type="button" class="to-top" (click)="toTop()">Back to top</button>
      <div class="wrap">
        <nav aria-label="Shop"><h2>Shop</h2><a routerLink="/products">All products</a><a routerLink="/categories">Categories</a><a routerLink="/products" [queryParams]="{ featured: true }">Featured</a></nav>
        <nav aria-label="Popular categories"><h2>Popular categories</h2><a *ngFor="let c of categories.slice(0, 5)" routerLink="/products" [queryParams]="{ category: c.slug }">{{ c.name }}</a></nav>
        <nav aria-label="Orders"><h2>Orders and help</h2><a routerLink="/orders">Track an order</a><a routerLink="/returns">Returns</a><a routerLink="/support">Get help</a></nav>
        <nav aria-label="Account"><h2>Account</h2>
          <ng-container *ngIf="auth.user$ | async; else visitor"><a routerLink="/profile">Your account</a><button type="button" class="link" (click)="signOut()">Sign out</button></ng-container>
          <ng-template #visitor><a routerLink="/auth/login">Sign in</a><a routerLink="/auth/register">Create account</a></ng-template><a routerLink="/wishlist">Wishlist</a><a routerLink="/cart">Cart</a></nav>
      </div>
      <div class="footer-end"><span class="wordmark" role="img" [attr.aria-label]="storeName"><app-logo></app-logo></span><button type="button" class="link" (click)="photos.toggle()">{{ (photos.moving$ | async) ? 'Stop photos changing' : 'Let photos change' }}</button></div>
    </footer>`,
})
export class StoreLayoutComponent implements OnInit {
  readonly storeName = environment.storeName;
  categories: Category[] = [];
  menu = false;
  q = '';
  category = '';
  /** Rebuilt when someone signs in or out, or their roles change. */
  accountLinks: { url: string; label: string; icon: string }[] = [];
  work: { url: string; label: string; icon: string }[] = [];
  roles = '';
  showsOrders = true;
  constructor(public photos: PhotosService, public auth: AuthService, public cart: CartService, private api: ApiService, private router: Router, private feedback: FeedbackService) {}

  ngOnInit(): void {
    this.auth.user$.subscribe(() => this.buildMenus());
    this.api.get<Category[]>('/categories').subscribe({ next: (c) => { this.categories = c.slice(0, 9); this.readUrl(); }, error: () => undefined });
    this.readUrl();
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => { this.menu = false; this.readUrl(); });
  }
  private buildMenus(): void {
    const { auth } = this;
    // Visitors keep the link: it leads to sign-in. A user who has never bought has no orders to see.
    this.showsOrders = !auth.user || auth.can('orders.place');
    this.roles = (auth.user?.roles ?? []).map((r) => ROLES[r]).join(', ');
    this.work = [
      ...(auth.can('admin.access') ? [{ url: '/admin', label: 'Admin', icon: 'gear' }] : []), ...(auth.can('products.own') ? [{ url: '/seller', label: 'My shop', icon: 'store' }] : []),
      ...(auth.can('deliveries.own') ? [{ url: '/deliveries', label: 'Deliveries', icon: 'truck' }] : []),
    ];
    this.accountLinks = [
      { url: '/profile', label: 'Your account', icon: 'user' }, ...(this.showsOrders ? [{ url: '/orders', label: 'Orders', icon: 'box' }] : []), { url: '/wishlist', label: 'Wishlist', icon: 'heart' },
      ...(this.showsOrders ? [{ url: '/returns', label: 'Returns', icon: 'undo' }] : []), { url: '/support', label: 'Help', icon: 'chat' },
      ...(canApply(auth) ? [{ url: '/sell', label: 'Sell with us', icon: 'store' }] : []),
    ];
  }
  search(): void {
    const q = this.q.trim();
    const category = this.category || null;
    if (q) this.router.navigate(['/search'], { queryParams: { q, category } });
    else if (category) this.router.navigate(['/products'], { queryParams: { category } });
  }
  toTop(): void { window.scrollTo({ top: 0, behavior: 'smooth' }); }
  signOut(): void {
    this.auth.logout().subscribe({ next: () => { this.router.navigateByUrl('/'); this.feedback.ok('You are signed out'); }, error: (e) => this.feedback.error(e) });
  }
  private readUrl(): void {
    const query = this.router.parseUrl(this.router.url).queryParams;
    this.q = query['q'] ?? '';
    this.category = this.categories.some((c) => c.slug === query['category']) ? query['category'] : '';
  }
}

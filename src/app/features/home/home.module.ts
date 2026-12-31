import { Component, NgModule, OnDestroy, OnInit } from '@angular/core';
import { RouterModule } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { ApiService, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Category, Product } from '../../core/models';
import { PhotosService } from '../../core/photos.service';
import { percentOff, photosOf } from '../../shared/blocks';
import { MoneyPipe } from '../../shared/pipes';
import { SharedModule } from '../../shared/shared.module';

interface Banner { _id: string; title: string; subtitle?: string; imageUrl: string; mobileImageUrl?: string; linkUrl?: string; position: string; }
interface Promotion { _id: string; name: string; description?: string; discountType: string; discountValue: number; endsAt: string; }
interface Home { banners: Banner[]; categories: Category[]; promotions: Promotion[]; featured: Product[]; newArrivals: Product[]; bestSellers: Product[]; }

interface Slide { heading: string; text: string; label: string; link: string; query?: object; image?: string; mobileImage?: string; products: Product[]; }
interface Aisle { category: Category; products: Product[]; }

@Component({
  selector: 'app-home',
  template: `
    <ng-container *ngIf="home as h; else wait">
      <nav class="category-strip" *ngIf="h.categories.length" aria-label="Shop by category"><div class="wrap">
        <a *ngFor="let c of h.categories" routerLink="/products" [queryParams]="{ category: c.slug }"><app-photo [url]="c.imageUrl" [seed]="c.name"></app-photo>{{ c.name }}</a></div></nav>
      <section class="carousel" *ngIf="slides[at] as s" aria-roledescription="carousel" aria-label="Highlights" [attr.data-tone]="at % 4" (mouseenter)="hold = true" (mouseleave)="hold = false" (focusin)="hold = true" (focusout)="hold = false">
        <picture *ngIf="s.image"><source *ngIf="s.mobileImage" media="(max-width: 640px)" [attr.srcset]="s.mobileImage | file" /><img [src]="s.image | file" alt="" /></picture>
        <div class="wrap">
          <div class="slide-text" [class.boxed]="s.image"><h1>{{ s.heading }}</h1><p *ngIf="s.text">{{ s.text }}</p>
            <a class="btn primary cta large" *ngIf="!isWeb(s.link); else outside" [routerLink]="s.link" [queryParams]="s.query">{{ s.label }}</a>
            <ng-template #outside><a class="btn primary cta large" [href]="s.link" rel="noopener">{{ s.label }}</a></ng-template></div>
          <div class="slide-products" *ngIf="s.products.length"><a *ngFor="let p of s.products" [routerLink]="['/products', p.slug]"><app-moving-photo [images]="photosOf(p)" [name]="p.name"></app-moving-photo><span>{{ p.name }}</span><strong>{{ p.price | money }}</strong></a></div>
        </div>
        <ng-container *ngIf="slides.length > 1"><button type="button" class="arrow" (click)="show(at - 1)" aria-label="Previous slide"><app-icon name="left"></app-icon></button><button type="button" class="arrow next" (click)="show(at + 1)" aria-label="Next slide"><app-icon name="right"></app-icon></button>
          <div class="dots"><button type="button" *ngFor="let x of slides; let i = index" [class.on]="i === at" (click)="show(i)" [attr.aria-label]="'Slide ' + (i + 1)" [attr.aria-pressed]="i === at"></button></div></ng-container>
      </section>

      <div class="wrap page home">
        <section class="offers" *ngIf="h.promotions.length" aria-label="Current offers">
          <a *ngFor="let p of h.promotions" routerLink="/products"><app-icon name="tag" [size]="26"></app-icon><span><strong>{{ p.discountType === 'percentage' ? p.discountValue + '%' : (p.discountValue | money) }} off: {{ p.name }}</strong><small>Until {{ p.endsAt | date: 'd MMMM' }}</small></span></a>
        </section>
        <ng-container *ngTemplateOutlet="cards; context: { list: aisles.slice(0, 4) }"></ng-container>
        <app-shelf title="Biggest discounts" [products]="deals"></app-shelf>
        <ng-container *ngFor="let s of sections; let first = first"><app-shelf [title]="s.title" [products]="s.items" [query]="s.query"></app-shelf>
          <ng-container *ngIf="first"><ng-container *ngTemplateOutlet="cards; context: { list: aisles.slice(4) }"></ng-container></ng-container></ng-container>
        <app-empty *ngIf="!h.newArrivals.length" icon="store" title="No products yet" text="Products will appear here as soon as they are published."></app-empty>
        <section class="card banner-strip" *ngFor="let b of lower"><img [src]="b.imageUrl | file" alt="" /><div><h2>{{ b.title }}</h2><p>{{ b.subtitle }}</p><a class="btn primary" *ngIf="b.linkUrl" [href]="safe(b.linkUrl)">Shop now</a></div></section>
      </div>
    </ng-container>
    <ng-template #cards let-list="list">
        <section class="aisles" *ngIf="list.length" aria-label="Popular in each category">
          <article class="card" *ngFor="let a of list"><h2>{{ a.category.name }}</h2>
            <div class="quad"><a *ngFor="let p of a.products.slice(0, 4)" [routerLink]="['/products', p.slug]"><app-moving-photo [images]="photosOf(p)" [name]="p.name"></app-moving-photo><span>{{ p.name }}</span></a></div>
            <a class="btn small" routerLink="/products" [queryParams]="{ category: a.category.slug }">See all in {{ a.category.name }}</a></article>
        </section>
    </ng-template>
    <ng-template #wait><div class="wrap page"><app-loader [error]="error" (retry)="load()"></app-loader></div></ng-template>`,
})
export class HomeComponent implements OnInit, OnDestroy {
  home?: Home;
  slides: Slide[] = [];
  lower: Banner[] = [];
  aisles: Aisle[] = [];
  deals: Product[] = [];
  sections: { title: string; items: Product[]; query?: object }[] = [];
  at = 0;
  hold = false;
  error = '';
  private readonly lists = new WeakMap<Product, string[]>();
  private timer?: ReturnType<typeof setInterval>;
  constructor(private photos: PhotosService, private api: ApiService, private auth: AuthService) {}

  ngOnInit(): void {
    this.load();
    this.timer = setInterval(() => { if (this.photos.moving$.value && !this.photos.view$.value && !this.hold && this.slides.length > 1) this.at = (this.at + 1) % this.slides.length; }, 6000);
  }
  ngOnDestroy(): void { clearInterval(this.timer); }
  /** Moving by hand ends the automatic change. */
  show(i: number): void { clearInterval(this.timer); this.at = (i + this.slides.length) % this.slides.length; }
  isWeb(url: string): boolean { return /^https?:\/\//i.test(url); }
  safe(url: string): string { return url.startsWith('/') || this.isWeb(url) ? url : '/products'; }
  /** The same list each time for the same product, so the photos do not start again. */
  photosOf(p: Product): string[] { let list = this.lists.get(p); if (!list) this.lists.set(p, (list = photosOf(p))); return list; }

  load(): void {
    this.error = '';
    this.api.get<Home>('/home').pipe(
      switchMap((home) => {
        const some = home.categories.slice(0, 8);
        const lists = some.map((category) => this.api.list<Product>('/products', { category: category.slug, limit: 12, sort: 'popularity' }).pipe(map((r) => ({ category, products: r.data })), catchError(() => of({ category, products: [] as Product[] }))));
        return (lists.length ? forkJoin(lists) : of([] as Aisle[])).pipe(map((aisles) => ({ home, aisles: aisles.filter((a) => a.products.length) })));
      }),
    ).subscribe({ next: (r) => this.arrange(r.home, r.aisles), error: (e) => (this.error = errorMessage(e)) });
  }

  private arrange(h: Home, aisles: Aisle[]): void {
    this.home = h;
    // Four cards sit side by side; categories with a full set of four products come first.
    this.aisles = [...aisles].sort((a, b) => Number(b.products.length >= 4) - Number(a.products.length >= 4));
    this.deals = aisles.flatMap((a) => a.products).filter((p) => percentOff(p) >= 1 && p.inStock).sort((a, b) => percentOff(b) - percentOff(a)).slice(0, 12);
    this.lower = h.banners.filter((b) => b.position !== 'hero');
    const banners = h.banners.filter((b) => b.position === 'hero').map((b): Slide => {
      const [link, search] = this.safe(b.linkUrl || '/products').split('?');
      const web = this.isWeb(b.linkUrl ?? '');
      return { heading: b.title, text: b.subtitle ?? '', label: 'Shop now', link: web ? b.linkUrl! : link, query: web || !search ? undefined : Object.fromEntries(new URLSearchParams(search)), image: b.imageUrl, mobileImage: b.mobileImageUrl, products: [] };
    });
    this.slides = banners.length ? banners : this.ownSlides();
    this.at = 0;
    const sold = h.bestSellers.filter((p) => p.soldCount > 0);
    this.sections = [
      { title: 'Featured products', items: h.featured, query: { featured: true } },
      { title: 'New arrivals', items: h.newArrivals, query: { sort: 'newest' } },
      { title: 'Best sellers', items: sold.length >= 4 ? sold : [], query: { sort: 'popularity' } },
    ];
    if (this.auth.isSignedIn) this.loadViewed();
  }
  /** Until staff add banners, the carousel is made from the real discounts in each category. */
  private ownSlides(): Slide[] {
    const slides = this.aisles.slice(0, 4).map((a): Slide => {
      const best = Math.max(...a.products.map(percentOff));
      return {
        heading: best >= 1 ? `Up to ${best}% off ${a.category.name}` : `Shop ${a.category.name}`, text: `Prices start at ${new MoneyPipe().transform(Math.min(...a.products.map((p) => p.price)))}`,
        label: 'Shop now', link: '/products', query: { category: a.category.slug }, products: [...a.products].sort((x, y) => percentOff(y) - percentOff(x)).slice(0, 3),
      };
    });
    return slides.length ? slides : [{ heading: `Welcome to ${environment.storeName}`, text: '', label: 'Browse products', link: '/products', products: [] }];
  }
  private loadViewed(): void {
    this.api.get<{ recentlyViewed: Product[] }>('/users/me/dashboard').subscribe({
      next: (d) => (this.sections = [{ title: 'Recently viewed', items: d.recentlyViewed }, ...this.sections]), error: () => undefined,
    });
  }
}

@NgModule({ declarations: [HomeComponent], imports: [SharedModule, RouterModule.forChild([{ path: '', component: HomeComponent }])] })
export class HomeModule {}

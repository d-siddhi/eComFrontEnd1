import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { BehaviorSubject, combineLatest, of } from 'rxjs';
import { catchError, distinctUntilChanged, map, switchMap, tap } from 'rxjs/operators';
import { ApiService, errorMessage } from '../../core/api.service';
import { Attribute, Brand, Category, Page, Product, ShopFront } from '../../core/models';

const SORTS = [{ value: '', label: 'Newest first' }, { value: 'popularity', label: 'Popularity' }, { value: 'price_asc', label: 'Price: low to high' }, { value: 'price_desc', label: 'Price: high to low' }, { value: 'rating', label: 'Rating' }];
const SORTS_SEARCH = [{ value: '', label: 'Relevance' }, ...SORTS.slice(1), { value: 'newest', label: 'Newest first' }];

/** Catalogue and search results. The address bar holds every filter, so results can be shared and the back button works. */
@Component({
  selector: 'app-listing',
  template: `
    <div class="wrap page">
      <div class="card listing-head"><h1>{{ heading }}</h1><p class="shop-about" *ngIf="shop as s">{{ s.city }}, selling here since {{ s.since | date: 'MMMM y' }}<span class="prose" *ngIf="s.description">{{ s.description }}</span></p><p class="muted" *ngIf="page" role="status">{{ page.pagination.total }} {{ page.pagination.total === 1 ? 'product' : 'products' }}</p>
        <button type="button" class="btn small only-small" (click)="open = !open" [attr.aria-expanded]="open"><app-icon name="filter" [size]="16"></app-icon> Filters<span *ngIf="active">({{ active }})</span></button>
        <div class="sorts" role="group" aria-label="Sort by"><span>Sort by</span><button type="button" *ngFor="let s of sorts" [class.on]="(params['sort'] || '') === s.value" [attr.aria-pressed]="(params['sort'] || '') === s.value" (click)="set({ sort: s.value })">{{ s.label }}</button></div></div>
      <div class="listing">
        <aside class="card filters" [class.open]="open" aria-label="Filters">
          <div class="section-head"><h2>Filters</h2><button type="button" class="link" *ngIf="active" (click)="reset()">Clear all</button></div>
          <fieldset *ngIf="categories.length"><legend>Category</legend>
            <button type="button" class="tree" [class.on]="!params['category']" (click)="set({ category: null })">All</button>
            <ng-container *ngTemplateOutlet="tree; context: { list: categories, depth: 0 }"></ng-container></fieldset>
          <fieldset *ngIf="brands.length"><legend>Brand</legend><div class="long"><label class="check" *ngFor="let b of brands"><input type="checkbox" [checked]="chosen('brand').includes(b.slug)" (change)="toggle('brand', b.slug)" /> {{ b.name }}</label></div></fieldset>
          <fieldset><legend>Price</legend><form class="range" (ngSubmit)="set({ minPrice: min, maxPrice: max })">
            <input type="number" min="0" name="min" [(ngModel)]="min" placeholder="From" aria-label="Lowest price" /><input type="number" min="0" name="max" [(ngModel)]="max" placeholder="To" aria-label="Highest price" /><button class="btn small">Go</button></form></fieldset>
          <fieldset *ngIf="attributes.length"><legend>Details</legend><label class="check" *ngFor="let a of attributes"><input type="checkbox" [checked]="chosen('attributes').includes(a.name + ':' + a.value)" (change)="toggle('attributes', a.name + ':' + a.value)" /> {{ a.name }}: {{ a.value }}</label></fieldset>
          <fieldset><legend>Rating</legend><label class="check" *ngFor="let r of ['', '4', '3', '2']"><input type="radio" name="rating" [checked]="(params['minRating'] || '') === r" (change)="set({ minRating: r })" /> {{ r ? r + ' stars and up' : 'Any rating' }}</label></fieldset>
          <fieldset><legend>Availability</legend><label class="check"><input type="checkbox" [checked]="params['inStock'] === 'true'" (change)="set({ inStock: params['inStock'] ? null : 'true' })" /> In stock only</label></fieldset>
        </aside>
        <section class="card" [attr.aria-busy]="busy" [class.busy]="busy">
          <ng-container *ngIf="page && !error; else wait">
            <div class="product-grid" *ngIf="page.data.length; else none"><app-product-card *ngFor="let p of page.data" [product]="p"></app-product-card></div>
            <app-pager [info]="page.pagination" (go)="set({ page: $event })"></app-pager>
          </ng-container>
        </section>
      </div>
    </div>
    <ng-template #tree let-list="list" let-depth="depth"><ng-container *ngFor="let c of list">
      <button type="button" class="tree" [style.padding-left.px]="10 + depth * 14" [class.on]="params['category'] === c.slug" (click)="set({ category: c.slug })">{{ c.name }}</button>
      <ng-container *ngIf="c.children?.length"><ng-container *ngTemplateOutlet="tree; context: { list: c.children, depth: depth + 1 }"></ng-container></ng-container></ng-container></ng-template>
    <ng-template #wait><app-loader [error]="error" (retry)="retry.next()"></app-loader></ng-template>
    <ng-template #none><app-empty icon="search" title="No products match" text="Try different words or remove a filter."><button type="button" class="btn" *ngIf="active" (click)="reset()">Clear all filters</button><a class="btn" *ngIf="!active" routerLink="/products">See all products</a></app-empty></ng-template>`,
})
export class ListingComponent implements OnInit {
  page?: Page<Product>;
  params: Params = {};
  categories: Category[] = [];
  brands: Brand[] = [];
  attributes: Attribute[] = [];
  min: number | null = null;
  max: number | null = null;
  readonly retry = new BehaviorSubject<void>(undefined);
  shop?: ShopFront;
  open = false;
  busy = false;
  error = '';
  constructor(private api: ApiService, private route: ActivatedRoute, private router: Router) {}

  ngOnInit(): void {
    this.api.get<Category[]>('/categories').pipe(catchError(() => of([]))).subscribe((c) => (this.categories = c));
    this.api.list<Brand>('/brands', { limit: 100 }).pipe(catchError(() => of({ data: [] as Brand[] }))).subscribe((b) => (this.brands = b.data.filter((x) => x.status === 'active').sort((x, y) => x.name.localeCompare(y.name))));
    this.route.queryParams.pipe(
      map((p) => p['seller'] as string | undefined), distinctUntilChanged(), tap(() => (this.shop = undefined)),
      switchMap((id) => (id ? this.api.get<ShopFront>(`/shops/${encodeURIComponent(id)}`).pipe(catchError(() => of(undefined))) : of(undefined))),
    ).subscribe((shop) => (this.shop = shop));
    combineLatest([this.route.queryParams, this.retry]).pipe(
      map(([p]) => p),
      tap((p) => { this.params = p; this.min = p['minPrice'] ? Number(p['minPrice']) : null; this.max = p['maxPrice'] ? Number(p['maxPrice']) : null; this.busy = true; this.error = ''; }),
      switchMap((p) => this.api.list<Product>('/products', { limit: 24, ...p }).pipe(catchError((e) => { this.error = errorMessage(e); return of(undefined); }))),
    ).subscribe((page) => {
      this.busy = false;
      if (!page) return;
      this.page = page;
      this.attributes = this.collectAttributes(page.data);
    });
  }

  get sorts(): { value: string; label: string }[] { return this.params['q'] ? SORTS_SEARCH : SORTS; }
  get heading(): string {
    if (this.params['seller']) return this.shop?.shopName ?? 'Shop';
    if (this.params['q']) return `Results for “${this.params['q']}”`;
    const find = (list: Category[]): string | undefined => {
      for (const c of list) { const name = c.slug === this.params['category'] ? c.name : find(c.children ?? []); if (name) return name; }
      return undefined;
    };
    return find(this.categories) ?? (this.params['featured'] ? 'Featured products' : 'All products');
  }
  get active(): number { return ['category', 'brand', 'minPrice', 'maxPrice', 'minRating', 'inStock', 'attributes', 'featured'].filter((k) => this.params[k]).length; }
  chosen(key: string): string[] { return this.params[key] ? String(this.params[key]).split(',') : []; }
  toggle(key: string, value: string): void {
    const now = this.chosen(key);
    this.set({ [key]: (now.includes(value) ? now.filter((v) => v !== value) : [...now, value]).join(',') });
  }
  set(change: Params): void {
    const next: Params = { ...this.params, page: null, ...change };
    Object.keys(next).forEach((k) => { if (next[k] === '' || next[k] === undefined || next[k] === null) delete next[k]; });
    this.router.navigate([], { relativeTo: this.route, queryParams: next });
  }
  reset(): void { this.router.navigate([], { relativeTo: this.route, queryParams: { ...(this.params['q'] && { q: this.params['q'] }), ...(this.params['seller'] && { seller: this.params['seller'] }) } }); }

  /** The API has no list of filterable attributes, so offer the ones found in these results plus any already chosen. */
  private collectAttributes(products: Product[]): Attribute[] {
    const seen = new Map<string, Attribute>();
    const add = (a: Attribute) => { if (!/[,:]/.test(a.name + a.value)) seen.set(`${a.name}:${a.value}`, a); };
    this.chosen('attributes').forEach((s) => { const [name, value = ''] = s.split(':'); add({ name, value }); });
    products.forEach((p) => p.attributes?.forEach(add));
    return [...seen.values()].slice(0, 15);
  }
}

import { Component, OnInit } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { ApiService, errorCode, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { CartService } from '../../core/cart.service';
import { FeedbackService } from '../../core/feedback.service';
import { Page, Product, Review, StockAlert, Variant, WishlistItem } from '../../core/models';

@Component({
  selector: 'app-product',
  template: `
    <div class="wrap page" *ngIf="product as p; else wait">
      <nav class="crumbs" aria-label="Breadcrumb"><a routerLink="/products">All products</a><ng-container *ngIf="p.category"> / <a routerLink="/products" [queryParams]="{ category: p.category.slug }">{{ p.category.name }}</a></ng-container></nav>
      <div class="card product">
        <div class="gallery">
          <div class="thumbs" *ngIf="p.images.length > 1"><button type="button" *ngFor="let i of p.images; let n = index" [class.on]="photo === i.url" (click)="photo = i.url" [attr.aria-label]="'Show image ' + (n + 1)"><app-photo [url]="i.url" [seed]="p.name"></app-photo></button></div>
          <app-photo class="main-photo" [url]="photo" [alt]="p.name" [seed]="p.name"></app-photo>
        </div>
        <div class="buy">
          <h1>{{ p.name }}</h1>
          <a class="brand" *ngIf="p.brand" routerLink="/products" [queryParams]="{ brand: p.brand.slug }">More from {{ p.brand.name }}</a>
          <a class="to-reviews" *ngIf="p.ratingCount" [routerLink]="[]" fragment="reviews"><app-stars [value]="p.ratingAverage" [count]="p.ratingCount"></app-stars></a>
          <div class="price-block"><p class="price big">{{ price | money }} <ng-container *ngIf="was > price"><s>{{ was | money }}</s> <em>{{ off }}% off</em></ng-container></p>
            <p class="save" *ngIf="was > price">You save {{ was - price | money }}</p></div>
          <fieldset class="choice" *ngFor="let g of groups"><legend>{{ g.name }}<span *ngIf="picked[g.name]">: {{ picked[g.name] }}</span></legend>
            <button type="button" *ngFor="let v of g.values" [class.on]="picked[g.name] === v" [class.gone]="!possible(g.name, v)" [attr.aria-pressed]="picked[g.name] === v" (click)="pick(g.name, v)">{{ v }}</button></fieldset>
          <p *ngIf="p.shortDescription">{{ p.shortDescription }}</p>
          <div class="highlights" *ngIf="p.attributes.length"><h2>Highlights</h2><dl><div *ngFor="let a of p.attributes.slice(0, 6)"><dt>{{ a.name }}</dt><dd>{{ a.value }}</dd></div></dl></div>
        </div>
        <aside class="buy-box" aria-label="Buy this product">
          <p class="price big">{{ price | money }}</p>
          <p class="availability" [class.out]="!available && !needsChoice" [class.choose]="needsChoice" role="status">{{ stockText }}</p>
          <ng-container *ngIf="available > 0 || needsChoice">
            <div class="quantity"><span>Quantity</span><div class="stepper"><button type="button" (click)="quantity = quantity - 1" [disabled]="quantity <= 1" aria-label="Fewer"><app-icon name="minus" [size]="16"></app-icon></button><output aria-label="Quantity">{{ quantity }}</output><button type="button" (click)="quantity = quantity + 1" [disabled]="quantity >= available" aria-label="More"><app-icon name="plus" [size]="16"></app-icon></button></div></div>
            <button type="button" class="btn primary add large" (click)="addToCart()" [disabled]="busy || needsChoice"><app-icon name="cart"></app-icon>{{ needsChoice ? 'Choose options' : busy ? 'Adding' : 'Add to cart' }}</button>
            <button type="button" class="btn primary cta large" (click)="addToCart(true)" [disabled]="busy || needsChoice">Buy now</button></ng-container>
          <ng-container *ngIf="!available && !needsChoice"><button type="button" class="btn primary large" *ngIf="!alert; else waiting" (click)="tellMe()" [disabled]="alertBusy"><app-icon name="bell" [size]="18"></app-icon> Tell me when it is back</button>
            <ng-template #waiting><p class="notice">We will send you a message and an email when this is back. <button type="button" class="link" [disabled]="alertBusy" (click)="tellMe()">Stop waiting</button></p></ng-template></ng-container>
          <button type="button" class="btn" (click)="toggleSaved()" [attr.aria-pressed]="!!savedId"><app-icon name="heart" [size]="18"></app-icon> {{ savedId ? 'Saved to wishlist' : 'Save to wishlist' }}</button>
          <ul class="facts"><li><app-icon name="undo" [size]="18"></app-icon> {{ p.isReturnable ? (p.returnWindowDays ? 'Returns accepted within ' + p.returnWindowDays + ' days of delivery' : 'Returns accepted') : 'This item cannot be returned' }}</li>
            <li *ngIf="p.warranty"><app-icon name="check" [size]="18"></app-icon> Warranty: {{ p.warranty }}</li>
            <li *ngIf="p.soldBy"><app-icon name="store" [size]="18"></app-icon> <span>Sold by <a routerLink="/products" [queryParams]="{ seller: p.seller }">{{ p.soldBy }}</a></span></li>
            <li class="muted">SKU {{ variant?.sku || p.sku }}</li></ul>
        </aside>
      </div>
      <app-shelf title="Similar products" [products]="similar" [query]="{ category: p.category?.slug }"></app-shelf>
      <section class="card about" *ngIf="p.description || p.attributes.length"><h2>About this product</h2><p class="prose" *ngIf="p.description">{{ p.description }}</p>
        <dl class="specs" *ngIf="p.attributes.length"><div *ngFor="let a of p.attributes"><dt>{{ a.name }}</dt><dd>{{ a.value }}</dd></div></dl></section>

      <section id="reviews" class="card reviews"><div class="section-head"><h2>Reviews</h2>
          <label class="inline" *ngIf="(reviews?.pagination?.total || 0) > 1">Sort by <select [(ngModel)]="sort" (ngModelChange)="loadReviews(1)"><option value="newest">Newest</option><option value="highest">Highest rated</option><option value="lowest">Lowest rated</option></select></label></div>
        <div class="review-columns"><div>
          <p *ngIf="reviews && !reviews.data.length">No reviews yet. If you have received this product, you can write the first one.</p>
          <article *ngFor="let r of reviews?.data"><app-stars [value]="r.rating"></app-stars><h3 *ngIf="r.title">{{ r.title }}</h3><p *ngIf="r.comment">{{ r.comment }}</p>
            <div class="photo-row" *ngIf="r.images.length"><a *ngFor="let i of r.images" [href]="i | file" target="_blank" rel="noopener"><app-photo [url]="i" alt="Photo from the reviewer" [seed]="i"></app-photo></a></div>
            <p class="muted">{{ r.reviewerName }}, {{ r.createdAt | date: 'd MMMM y' }} <button type="button" class="link" *ngIf="auth.isSignedIn" (click)="report(r)">Report</button></p></article>
          <app-pager [info]="reviews?.pagination" (go)="loadReviews($event)"></app-pager></div>
          <form class="panel" *ngIf="auth.isSignedIn && !reviewSent; else reviewNote" [formGroup]="reviewForm" (ngSubmit)="sendReview()"><h3>Write a review</h3>
            <fieldset class="rate"><legend>Your rating</legend><label *ngFor="let n of [1, 2, 3, 4, 5]" [class.lit]="reviewForm.value.rating! >= n"><input type="radio" formControlName="rating" [value]="n" /><span class="sr">{{ n }} stars</span><span aria-hidden="true">★</span></label></fieldset>
            <app-field label="Title" [optional]="true"><input formControlName="title" maxlength="120" /></app-field><app-field label="Review" [optional]="true"><textarea rows="4" formControlName="comment" maxlength="2000"></textarea></app-field>
            <app-image-input formControlName="images" [multiple]="true"></app-image-input>
            <p class="form-error" *ngIf="reviewError" role="alert">{{ reviewError }}</p><button class="btn primary" [disabled]="reviewBusy">Send review</button></form>
          <ng-template #reviewNote><p class="panel" *ngIf="reviewSent; else signIn">Thank you. Your review will appear once it has been checked.</p></ng-template>
          <ng-template #signIn><p class="panel"><a routerLink="/auth/login" [queryParams]="{ returnUrl: router.url }">Sign in</a> to review a product you have received.</p></ng-template></div></section>
    </div>
    <ng-template #wait><div class="wrap page"><app-empty *ngIf="missing; else loading" icon="search" title="This product is not available" text="It may have been withdrawn from sale."><a class="btn primary" routerLink="/products">Browse products</a></app-empty>
      <ng-template #loading><app-loader [error]="error" (retry)="load()"></app-loader></ng-template></div></ng-template>`,
})
export class ProductComponent implements OnInit {
  product?: Product;
  groups: { name: string; values: string[] }[] = [];
  picked: Record<string, string> = {};
  variant: Variant | null = null;
  photo?: string;
  quantity = 1;
  similar: Product[] = [];
  savedId = '';
  alerts: StockAlert[] = [];
  alertBusy = false;
  reviews?: Page<Review>;
  sort = 'newest';
  reviewSent = false;
  reviewBusy = false;
  reviewError = '';
  reviewForm = this.fb.nonNullable.group({ rating: [0, Validators.min(1)], title: [''], comment: [''], images: [[] as string[]] });
  busy = false;
  missing = false;
  error = '';
  private slug = '';
  constructor(public auth: AuthService, public router: Router, private api: ApiService, private cart: CartService, private feedback: FeedbackService, private route: ActivatedRoute, private fb: FormBuilder, private title: Title) {}

  ngOnInit(): void { this.route.paramMap.subscribe((p) => { this.slug = p.get('slug')!; this.load(); }); }
  load(): void {
    this.product = undefined;
    this.error = '';
    this.missing = false;
    this.api.get<Product>(`/products/${this.slug}`).subscribe({ next: (p) => this.show(p), error: (e) => { this.missing = e.status === 404; this.error = errorMessage(e); } });
  }

  get price(): number { return this.variant?.price ?? this.product!.price; }
  get was(): number { return this.variant?.compareAtPrice ?? (this.variant && this.variant.price !== this.product!.price ? 0 : this.product!.compareAtPrice ?? 0); }
  get off(): number { return Math.floor(100 - (this.price / this.was) * 100); }
  get needsChoice(): boolean { return this.product!.hasVariants && !this.variant && this.product!.availableQuantity > 0; }
  get available(): number { return this.product!.hasVariants ? this.variant?.availableQuantity ?? 0 : this.product!.availableQuantity; }
  get stockText(): string {
    if (this.needsChoice) return 'Choose your options to see availability';
    if (!this.available) return 'Out of stock';
    return this.available <= 5 ? `Only ${this.available} left in stock` : 'In stock';
  }
  /** Can this value be combined with the other choices already made? */
  possible(name: string, value: string): boolean { return !!this.match({ ...this.picked, [name]: value }, true); }
  pick(name: string, value: string): void {
    // Choosing a value that clashes with the rest starts a new combination from it.
    this.picked = this.match({ ...this.picked, [name]: value }) ? { ...this.picked, [name]: value } : { [name]: value };
    this.variant = Object.keys(this.picked).length === this.groups.length ? this.match(this.picked) ?? null : null;
    this.quantity = Math.max(1, Math.min(this.quantity, this.available || 1));
    if (this.variant?.imageUrl) this.photo = this.variant.imageUrl;
  }
  addToCart(checkout = false): void {
    if (!this.auth.isSignedIn) {
      this.cart.addAfterSignIn(this.product!, this.variant, this.quantity);
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: checkout ? '/checkout' : this.router.url, buying: 1 } });
      return;
    }
    this.busy = true;
    this.cart.add(this.product!, this.variant, this.quantity).subscribe({
      next: () => { this.busy = false; if (checkout) this.router.navigateByUrl('/checkout'); else this.feedback.ok(`${this.product!.name} is in your cart`, { label: 'View cart', url: '/cart' }); },
      error: (e) => { this.busy = false; this.feedback.error(e); },
    });
  }
  toggleSaved(): void {
    if (!this.auth.isSignedIn) { this.router.navigate(['/auth/login'], { queryParams: { returnUrl: this.router.url } }); return; }
    const request = this.savedId ? this.api.delete<WishlistItem[]>(`/wishlist/items/${this.savedId}`) : this.api.post<WishlistItem[]>('/wishlist/items', { product: this.product!._id, variant: this.variant?._id ?? null });
    request.subscribe({ next: (list) => this.findSaved(list), error: (e) => this.feedback.error(e) });
  }
  /** The request for exactly what is shown: this option, or any option when none is chosen. */
  get alert(): StockAlert | undefined { return this.alerts.find((a) => a.product.id === this.product!._id && (a.variant?.id ?? null) === (this.variant?._id ?? null)); }
  tellMe(): void {
    if (!this.auth.isSignedIn) { this.router.navigate(['/auth/login'], { queryParams: { returnUrl: this.router.url } }); return; }
    this.alertBusy = true;
    const request = this.alert ? this.api.delete<StockAlert[]>(`/stock-alerts/${this.alert._id}`) : this.api.post<StockAlert[]>('/stock-alerts', { product: this.product!._id, variant: this.variant?._id ?? null });
    request.subscribe({
      next: (list) => { this.alertBusy = false; this.alerts = list; },
      error: (e) => {
        this.alertBusy = false;
        // It came back while this page was open, so show it as it is now.
        if (errorCode(e) === 'IN_STOCK') { this.feedback.ok('Good news: this is in stock now'); this.load(); } else this.feedback.error(e);
      },
    });
  }
  loadReviews(page: number): void { this.api.list<Review>(`/products/${this.product!._id}/reviews`, { page, limit: 5, sort: this.sort }).subscribe({ next: (r) => (this.reviews = r), error: (e) => this.feedback.error(e) }); }
  sendReview(): void {
    if (this.reviewForm.invalid) { this.reviewError = 'Choose a rating from 1 to 5 stars.'; return; }
    this.reviewBusy = true;
    this.reviewError = '';
    this.api.post<{ status: string }>(`/products/${this.product!._id}/reviews`, this.reviewForm.getRawValue()).subscribe({
      next: (r) => { this.reviewSent = true; if (r.status === 'approved') this.load(); },
      error: (e) => { this.reviewBusy = false; this.reviewError = e.status === 409 ? 'You have already reviewed this product.' : errorMessage(e); },
    });
  }
  report(r: Review): void {
    this.feedback.ask({ title: 'Report this review?', text: 'Our team will check whether it breaks the review rules.', confirm: 'Report review' })
      .subscribe(() => this.api.post(`/reviews/${r._id}/report`).subscribe({ next: () => this.feedback.ok('Thank you. Our team will check this review.'), error: (e) => this.feedback.error(e) }));
  }

  private show(p: Product): void {
    this.product = p;
    this.title.setTitle(`${p.name} · ${environment.storeName}`);
    this.photo = (p.images.find((i) => i.isPrimary) ?? p.images[0])?.url;
    this.variant = null;
    this.picked = {};
    this.quantity = 1;
    const groups = new Map<string, Set<string>>();
    (p.variants ?? []).forEach((v) => v.attributes.forEach((a) => groups.set(a.name, (groups.get(a.name) ?? new Set()).add(a.value))));
    this.groups = [...groups].map(([name, values]) => ({ name, values: [...values] }));
    // Nothing to decide when a group has a single value.
    this.groups.filter((g) => g.values.length === 1).forEach((g) => this.pick(g.name, g.values[0]));
    this.loadReviews(1);
    this.similar = [];
    if (p.category) this.api.list<Product>('/products', { category: p.category.slug, limit: 13 }).subscribe({ next: (r) => { if (this.product === p) this.similar = r.data.filter((x) => x._id !== p._id); }, error: () => undefined });
    if (!this.auth.isSignedIn) return;
    this.api.post('/users/me/recently-viewed', { product: p._id }).subscribe({ error: () => undefined });
    this.api.get<StockAlert[]>('/stock-alerts').subscribe({ next: (l) => (this.alerts = l), error: () => undefined });
    this.api.get<WishlistItem[]>('/wishlist').subscribe({ next: (l) => this.findSaved(l), error: () => undefined });
  }
  private findSaved(list: WishlistItem[]): void { this.savedId = list.find((i) => i.product?.id === this.product?._id)?.itemId ?? ''; }
  private match(picked: Record<string, string>, stocked = false): Variant | undefined {
    return this.product!.variants?.find((v) => (!stocked || v.inStock) && Object.entries(picked).every(([n, val]) => v.attributes.some((a) => a.name === n && a.value === val)));
  }
}

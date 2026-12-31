import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { humanize } from '../core/constants';
import { PhotosService } from '../core/photos.service';
import { Pagination, Product, StatusEvent, Totals } from '../core/models';

export function percentOff(p: Product): number {
  const was = p.compareAtPrice ?? 0;
  return was > p.price ? Math.floor(100 - (p.price / was) * 100) : 0;
}

/** Every photo of a product, the main one first. */
export function photosOf(p: Product): string[] {
  return [...new Set([...(p.images ?? [])].sort((a, b) => Number(!!b.isPrimary) - Number(!!a.isPrimary)).map((i) => i.url))];
}

@Component({
  selector: 'app-product-card', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="product-card" [routerLink]="['/products', product.slug]">
      <app-moving-photo [images]="images" [name]="product.name"></app-moving-photo>
      <span class="brand" *ngIf="product.brand">{{ product.brand.name }}</span>
      <span class="name">{{ product.name }}</span>
      <app-stars *ngIf="product.ratingCount" [value]="product.ratingAverage" [count]="product.ratingCount"></app-stars>
      <span class="price">{{ product.price | money }} <ng-container *ngIf="off >= 1"><s>{{ product.compareAtPrice | money }}</s> <em>{{ off }}% off</em></ng-container></span>
      <span class="stock-note" *ngIf="product.inStock === false">Out of stock</span>
      <span class="stock-note few" *ngIf="product.availableQuantity > 0 && product.availableQuantity <= 5">Only {{ product.availableQuantity }} left</span>
    </a>
    <button type="button" class="zoom-button" *ngIf="images.length" (click)="photos.open(images, product.name)" [attr.aria-label]="'Zoom photos of ' + product.name"><app-icon name="zoom" [size]="18"></app-icon></button>`,
})
export class ProductCardComponent implements OnChanges {
  @Input() product!: Product;
  images: string[] = [];
  constructor(public photos: PhotosService) {}
  ngOnChanges(): void { this.images = photosOf(this.product); }
  get off(): number { return percentOff(this.product); }
}

/** One row of products that scrolls sideways. */
@Component({
  selector: 'app-shelf', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card shelf" *ngIf="products.length">
      <div class="section-head"><h2>{{ title }}</h2><a class="btn small primary" *ngIf="query" routerLink="/products" [queryParams]="query">View all</a></div>
      <div class="shelf-frame" [class.scrolls]="scrolls" (mouseenter)="measure(row)" (focusin)="measure(row)">
        <button type="button" class="arrow" (click)="move(row, -1)" aria-label="Scroll back"><app-icon name="left"></app-icon></button>
        <div class="shelf-row" #row tabindex="0" role="group" [attr.aria-label]="title"><app-product-card *ngFor="let p of products" [product]="p"></app-product-card></div>
        <button type="button" class="arrow next" (click)="move(row, 1)" aria-label="Scroll forward"><app-icon name="right"></app-icon></button>
      </div>
    </section>`,
})
export class ShelfComponent {
  @Input() title = '';
  @Input() products: Product[] = [];
  @Input() query?: object;
  scrolls = false;
  /** The arrows are only useful when some products are out of view. */
  measure(row: HTMLElement): void { this.scrolls = row.scrollWidth > row.clientWidth + 1; }
  move(row: HTMLElement, way: number): void { row.scrollBy({ left: way * row.clientWidth * 0.8, behavior: 'smooth' }); }
}

/** Shown while a page has no data yet: either loading, or the error with a way to try again. */
@Component({
  selector: 'app-loader', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="loader" *ngIf="!error; else failed" role="status"><span class="spinner"></span> Loading</div>
    <ng-template #failed>
      <div class="empty" role="alert"><app-icon name="alert" [size]="28"></app-icon><p>{{ error }}</p>
        <button type="button" class="btn" (click)="retry.emit()">Try again</button></div>
    </ng-template>`,
})
export class LoaderComponent {
  @Input() error = '';
  @Output() retry = new EventEmitter<void>();
}

@Component({
  selector: 'app-empty', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="empty"><app-icon [name]="icon" [size]="28"></app-icon><h2 *ngIf="title">{{ title }}</h2><p *ngIf="text">{{ text }}</p><ng-content></ng-content></div>`,
})
export class EmptyComponent {
  @Input() icon = 'box';
  @Input() title = '';
  @Input() text = '';
}

@Component({
  selector: 'app-pager', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="pager" *ngIf="info && info.pages > 1" aria-label="Pages">
      <button type="button" class="btn small" [disabled]="info.page <= 1" (click)="go.emit(info.page - 1)"><app-icon name="left" [size]="16"></app-icon> Previous</button>
      <span>Page {{ info.page }} of {{ info.pages }}</span>
      <button type="button" class="btn small" [disabled]="info.page >= info.pages" (click)="go.emit(info.page + 1)">Next <app-icon name="right" [size]="16"></app-icon></button>
    </nav>`,
})
export class PagerComponent {
  @Input() info?: Pagination;
  @Output() go = new EventEmitter<number>();
}

@Component({
  selector: 'app-totals', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dl class="totals">
      <div><dt>Items</dt><dd>{{ totals.subtotal | money: currency }}</dd></div>
      <div *ngIf="totals.promotionDiscount" class="saving"><dt>Offers</dt><dd>−{{ totals.promotionDiscount | money: currency }}</dd></div>
      <div *ngIf="totals.couponDiscount" class="saving"><dt>Coupon {{ coupon }}</dt><dd>−{{ totals.couponDiscount | money: currency }}</dd></div>
      <div *ngIf="!totals.taxInclusive"><dt>Tax</dt><dd>{{ totals.tax | money: currency }}</dd></div>
      <div><dt>Delivery</dt><dd>{{ delivery ? (totals.shippingCharge ? (totals.shippingCharge | money: currency) : 'Free') : 'Added at checkout' }}</dd></div>
      <div class="grand"><dt>Total</dt><dd>{{ totals.grandTotal | money: currency }}</dd></div>
      <p class="muted" *ngIf="totals.taxInclusive && totals.tax">Includes {{ totals.tax | money: currency }} tax</p>
    </dl>`,
})
export class TotalsComponent {
  @Input() totals!: Totals;
  @Input() currency?: string;
  @Input() coupon?: string | null;
  @Input() delivery = false;
}

@Component({
  selector: 'app-timeline', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="timeline">
      <li *ngFor="let e of newestFirst">
        <strong>{{ e.status | label }}</strong><span class="muted">{{ e.changedAt || e.at | date: 'd MMM y, h:mm a' }}</span>
        <p *ngIf="e.location || e.note">{{ e.location }}{{ e.location && e.note ? '. ' : '' }}{{ e.note }}</p>
      </li>
    </ol>`,
})
export class TimelineComponent {
  @Input() events: StatusEvent[] = [];
  get newestFirst(): StatusEvent[] { return [...this.events].reverse(); }
}

/** The main steps of an order, with the current one marked. */
@Component({
  selector: 'app-progress', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="progress" *ngIf="at >= 0" aria-label="Order progress">
      <li *ngFor="let s of steps; let i = index" [class.done]="i <= at" [attr.aria-current]="i === at ? 'step' : null"><span></span>{{ name(s) }}</li>
    </ol>`,
})
export class ProgressComponent {
  readonly steps = ['placed', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered'];
  readonly name = humanize;
  @Input() status = '';
  get at(): number { return this.steps.indexOf(this.status === 'processing' ? 'confirmed' : this.status); }
}

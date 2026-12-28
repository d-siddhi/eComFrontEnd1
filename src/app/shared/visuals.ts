import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { drawing } from './art';

const ICONS: Record<string, string> = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l4.5 4.5',
  cart: 'M3 4h2.5l2.2 11h10.6L20.5 7H6.2M9 20h.01M17 20h.01',
  heart: 'M12 20S4 15 4 9.2A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.2C20 15 12 20 12 20Z',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4.5 20c.8-3.6 3.8-5 7.5-5s6.7 1.4 7.5 5',
  menu: 'M4 7h16M4 12h16M4 17h16', close: 'M6 6l12 12M18 6 6 18', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5', right: 'M9 5l7 7-7 7', left: 'M15 5l-7 7 7 7', down: 'M5 9l7 7 7-7',
  trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13', edit: 'M4 20h4L19 9l-4-4L4 16v4Z', bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16ZM10 21h4',
  box: 'M4 8l8-4 8 4v8l-8 4-8-4V8ZM4 8l8 4 8-4M12 12v8', truck: 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19h.01M17 19h.01',
  card: 'M3 6h18v12H3zM3 10h18M7 15h3', undo: 'M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3', chat: 'M4 5h16v11H10l-5 4v-4H4V5Z',
  tag: 'M4 4h8l8 8-8 8-8-8V4ZM8.5 8.5h.01', chart: 'M4 20h16M7 16v-5M12 16V6M17 16v-8', gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2',
  users: 'M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM2.5 19c.7-3 3-4.300 6.500-4.300s5.800 1.300 6.500 4.300M16 5.300a3.500 3.500 0 0 1 0 6.400M18 15c2 .6 3.100 1.900 3.500 4',
  filter: 'M4 6h16M7 12h10M10 18h4', pin: 'M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21ZM12 7.500a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4v-9Z', image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.500 9h.01', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', alert: 'M12 4l9 16H3L12 4ZM12 10v4M12 17h.01', star: 'M12 4l2.500 5.200 5.700.800-4.100 4 1 5.600L12 16.900 6.900 19.600l1-5.600-4.100-4 5.700-.800L12 4Z',
  store: 'M4 10v10h16V10M3 10l2-6h14l2 6M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0',
};

@Component({
  selector: 'app-icon', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg [attr.width]="size" [attr.height]="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="path" /></svg>`,
})
export class IconComponent {
  @Input() name = '';
  @Input() size = 20;
  get path(): string { return ICONS[this.name] ?? ''; }
}

/** A photo, or a drawing of the kind of product when there is no photo or it cannot be loaded. */
@Component({
  selector: 'app-photo', changeDetection: ChangeDetectionStrategy.OnPush, host: { class: 'photo' },
  template: `
    <img *ngIf="url && url !== failed; else drawn" [src]="url | file" [alt]="alt" loading="lazy" (error)="failed = url" />
    <ng-template #drawn><span class="drawn" [innerHTML]="art"></span></ng-template>`,
})
export class PhotoComponent implements OnChanges {
  @Input() url?: string | null;
  @Input() alt = '';
  @Input() seed = '';
  failed?: string | null;
  art: SafeHtml = '';
  constructor(private sanitizer: DomSanitizer) {}
  // Safe: the markup is built only from our own drawings. The name just selects one.
  ngOnChanges(): void { this.art = this.sanitizer.bypassSecurityTrustHtml(drawing(this.seed)); }
}

@Component({
  selector: 'app-stars', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="rating" [class.low]="value < 3" role="img" [attr.aria-label]="value + ' out of 5 stars'">{{ value | number: '1.0-1' }} ★</span>
    <span class="muted" *ngIf="count !== undefined"> {{ count | number }} {{ count === 1 ? 'rating' : 'ratings' }}</span>`,
})
export class StarsComponent {
  @Input() value = 0;
  @Input() count?: number;
}

const TONES: Record<string, string> = {
  in_stock: 'good', low_stock: 'warn', out_of_stock: 'bad', delivered: 'good', paid: 'good', success: 'good', active: 'good', approved: 'good', refund_completed: 'good', replacement_completed: 'good', resolved: 'good', confirmed: 'good',
  cancelled: 'bad', failed: 'bad', rejected: 'bad', failed_delivery: 'bad', returned_to_sender: 'bad', suspended: 'bad', deactivated: 'bad', urgent: 'bad',
  pending: 'warn', requested: 'warn', placed: 'warn', info_requested: 'warn', open: 'warn', partially_refunded: 'warn', initiated: 'warn', high: 'warn', under_review: 'warn',
  shipped: 'info', out_for_delivery: 'info', in_transit: 'info', dispatched: 'info', processing: 'info', packed: 'info', assigned: 'info', in_progress: 'info', item_received: 'info', inspected: 'info', created: 'info',
};
@Component({
  selector: 'app-status', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="status" [attr.data-tone]="tone">{{ value | label }}</span>`,
})
export class StatusComponent {
  @Input() value = '';
  get tone(): string { return TONES[this.value] ?? 'plain'; }
}

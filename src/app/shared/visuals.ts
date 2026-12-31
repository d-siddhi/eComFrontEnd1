import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { drawing } from './art';

const ICONS: Record<string, string> = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l4.5 4.5',
  pause: 'M9 6v12M15 6v12', play: 'M8 5.500l10 6.500-10 6.500V5.500Z',
  zoom: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l4.5 4.5M11 8v6M8 11h6',
  cart: 'M3 4h2.5l2.2 11h10.6L20.5 7H6.2M9 20h.01M17 20h.01',
  heart: 'M12 20S4 15 4 9.2A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.2C20 15 12 20 12 20Z',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4.5 20c.8-3.6 3.8-5 7.5-5s6.7 1.4 7.5 5',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', eyeOff: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM4 4l16 16',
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

/** The UrbanCart logo: the "U" is a shopping cart with city buildings in it. It takes the text colour around it; copies for other uses are in src/assets. */
@Component({
  selector: 'app-logo', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 3 305 58" aria-hidden="true"><path fill="currentColor" d="M4 5H15a4 4 0 0 1 4 4V27a9.500 9.500 0 0 0 9.500 9.500H38.500a9.500 9.500 0 0 0 9.500-9.500V13a4 4 0 0 1 4-4h2.500a4 4 0 0 1 4 4V27a20 20 0 0 1-20 20H28.500a20 20 0 0 1-20-20V13H4a4 4 0 0 1 0-8ZM71.85 32.8 69.26 27.26H71.5Q72.16 23.66 74.31 21.53Q76.47 19.41 80.31 19.41Q81.08 19.41 81.73 19.49Q82.39 19.58 82.94 19.72L83.59 29.75Q82.82 29.59 81.85 29.5Q80.88 29.41 79.95 29.41Q76.84 29.41 74.82 30.34Q72.8 31.26 71.85 32.8ZM61.5 47V20H71.5L71.06 29.37H72.05V47ZM105.36 47.8Q102.31 47.8 100.25 46.89Q98.2 45.98 97 44.32Q95.81 42.65 95.33 40.39H92.86L95.16 34.15Q95.22 35.67 95.88 36.8Q96.53 37.93 97.85 38.54Q99.17 39.15 101.17 39.15Q103.85 39.15 105.34 37.9Q106.83 36.64 106.83 34.21V32.55Q106.83 30.07 105.45 28.8Q104.07 27.52 101.35 27.52Q99.81 27.52 98.55 28Q97.3 28.48 96.38 29.29Q95.47 30.1 94.95 31.09L93.46 26.61H95.46Q95.91 24.47 97.06 22.78Q98.21 21.09 100.3 20.13Q102.39 19.17 105.62 19.17Q111.24 19.17 114.37 22.57Q117.49 25.97 117.49 32.67V34.16Q117.49 40.88 114.32 44.34Q111.16 47.8 105.36 47.8ZM84.79 47V10.44H95.27V19.49L95.12 29.12L95.16 29.71V38.32L94.98 39.43L95.32 47ZM140.2 47 140.55 39.78 140.44 38.93V31.91L140.34 30.6Q140.34 28.7 138.82 27.76Q137.3 26.82 133.79 26.82Q130.55 26.82 127.6 27.52Q124.66 28.22 121.86 29.15L122.83 21.49Q124.49 20.82 126.48 20.28Q128.48 19.74 130.79 19.42Q133.1 19.09 135.68 19.09Q140.19 19.09 143.1 20.09Q146 21.08 147.65 22.83Q149.29 24.57 149.96 26.86Q150.63 29.15 150.63 31.74V47ZM130.05 47.8Q125.23 47.8 122.76 45.68Q120.29 43.55 120.29 39.79V39.33Q120.29 34.87 123.36 32.96Q126.43 31.05 132.46 30.49L141.07 29.7L141.44 35.21L133.57 36.07Q131.87 36.26 131.15 36.77Q130.42 37.28 130.42 38.26V38.36Q130.42 39.27 131.16 39.83Q131.9 40.4 133.69 40.4Q135.52 40.4 136.86 39.97Q138.2 39.53 139.11 38.81Q140.01 38.09 140.53 37.25L142.23 40.75H140.2Q139.73 42.76 138.62 44.36Q137.51 45.95 135.44 46.87Q133.37 47.8 130.05 47.8ZM173.98 47V32.91Q173.98 31.54 173.6 30.38Q173.22 29.23 172.21 28.54Q171.2 27.85 169.3 27.85Q167.84 27.85 166.77 28.29Q165.71 28.74 164.98 29.47Q164.25 30.2 163.77 31.08L162.49 26.61H163.95Q164.4 24.51 165.59 22.83Q166.78 21.14 168.88 20.16Q170.99 19.17 174.17 19.17Q177.64 19.17 179.94 20.45Q182.23 21.73 183.38 24.24Q184.53 26.75 184.53 30.45V47ZM153.43 47V20H163.96L163.57 28.13L163.98 29.11V47ZM206.57 48.07Q196.91 48.07 192.12 43.44Q187.33 38.8 187.33 30.39V27.88Q187.33 19.64 192.09 15.04Q196.85 10.44 206.38 10.44Q208.83 10.44 210.93 10.76Q213.04 11.08 214.82 11.65Q216.6 12.22 218.07 12.99L218.92 21.89Q216.7 20.92 214.12 20.21Q211.54 19.49 208.28 19.49Q203.27 19.49 200.92 21.77Q198.58 24.05 198.58 28.02V30.19Q198.58 34.19 200.96 36.5Q203.34 38.8 208.8 38.8Q211.9 38.8 214.45 38.08Q217.01 37.36 219.24 36.39L218.38 45.48Q216.96 46.22 215.16 46.82Q213.36 47.41 211.21 47.74Q209.07 48.07 206.57 48.07ZM241.95 47 242.29 39.78 242.18 38.93V31.91L242.08 30.6Q242.08 28.7 240.56 27.76Q239.04 26.82 235.54 26.82Q232.29 26.82 229.35 27.52Q226.4 28.22 223.61 29.15L224.58 21.49Q226.24 20.82 228.23 20.28Q230.23 19.74 232.53 19.42Q234.84 19.09 237.43 19.09Q241.93 19.09 244.84 20.09Q247.75 21.08 249.39 22.83Q251.04 24.57 251.7 26.86Q252.37 29.15 252.37 31.74V47ZM231.79 47.8Q226.98 47.8 224.51 45.68Q222.04 43.55 222.04 39.79V39.33Q222.04 34.87 225.11 32.96Q228.18 31.05 234.21 30.49L242.82 29.7L243.18 35.21L235.32 36.07Q233.62 36.26 232.9 36.77Q232.17 37.28 232.17 38.26V38.36Q232.17 39.27 232.91 39.83Q233.64 40.4 235.44 40.4Q237.27 40.4 238.61 39.97Q239.94 39.53 240.85 38.81Q241.76 38.09 242.27 37.25L243.98 40.75H241.94Q241.48 42.76 240.37 44.36Q239.26 45.95 237.19 46.87Q235.12 47.8 231.79 47.8ZM265.52 32.8 262.94 27.26H265.18Q265.83 23.66 267.99 21.53Q270.14 19.41 273.99 19.41Q274.75 19.41 275.41 19.49Q276.07 19.58 276.61 19.72L277.27 29.75Q276.5 29.59 275.52 29.5Q274.55 29.41 273.63 29.41Q270.52 29.41 268.49 30.34Q266.47 31.26 265.52 32.8ZM255.17 47V20H265.18L264.74 29.37H265.73V47ZM294.28 47.72Q289.78 47.72 287.21 46.42Q284.64 45.12 283.57 42.56Q282.5 40.01 282.5 36.26V24.37H292.99V34.83Q292.99 36.95 293.95 37.94Q294.92 38.93 297.94 38.93Q299.52 38.93 301.19 38.56Q302.87 38.19 304.15 37.7L303.16 46.09Q301.45 46.86 299.2 47.29Q296.95 47.72 294.28 47.72ZM278.47 28.11V20H303.95L302.95 28.11ZM282.71 20.77 282.66 13.54 293.08 12.74 292.73 20.77Z"/><path fill="#ffb020" d="M21.500 23.500a1.500 1.500 0 0 1 1.500-1.500H30V34H28.500a7 7 0 0 1-7-7Z"/><path fill="#ffb020" d="M37 9.500A1.500 1.500 0 0 1 38.500 8H44a1.500 1.500 0 0 1 1.500 1.500V27a7 7 0 0 1-7 7H37Z"/><path fill="#ff8a1f" d="M29.500 16.500A1.500 1.500 0 0 1 31 15H37.500V34H29.500Z"/><circle fill="#ffb020" cx="24.500" cy="55" r="5"/><circle fill="#ff8a1f" cx="42.500" cy="55" r="5"/></svg>`,
})
export class LogoComponent {}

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

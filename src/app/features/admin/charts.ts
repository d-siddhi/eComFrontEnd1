import { Component, Input, OnChanges } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface Point { label: string; value: number; note?: string; }
interface Bar extends Point { x: number; y: number; h: number; path: string; }

/** One series of values over time. The exact numbers are always in the table beside it. */
@Component({
  selector: 'app-columns',
  template: `
    <figure class="chart" (mouseleave)="on = -1"><svg [attr.viewBox]="'0 0 ' + W + ' ' + H" role="img" [attr.aria-label]="title">
      <g *ngFor="let t of ticks"><line [attr.x1]="L" [attr.x2]="W" [attr.y1]="t.y" [attr.y2]="t.y" class="grid" /><text [attr.x]="L - 8" [attr.y]="t.y + 4" text-anchor="end">{{ t.text }}</text></g>
      <g *ngFor="let b of bars; let i = index" (mouseenter)="on = i"><rect [attr.x]="L + i * step" y="0" [attr.width]="step" [attr.height]="H - B" fill="transparent" /><path [attr.d]="b.path" class="mark" [class.dim]="on >= 0 && on !== i" /><text *ngIf="i % every === 0" [attr.x]="L + (i + 0.5) * step" [attr.y]="H - 6" text-anchor="middle">{{ b.label }}</text></g></svg>
      <div class="tip" *ngIf="bars[on] as b" [style.left.%]="(b.x / W) * 100" [style.top.%]="(b.y / H) * 100"><strong>{{ money ? (b.value | money) : b.value }}</strong>{{ b.label }}<ng-container *ngIf="b.note">, {{ b.note }}</ng-container></div></figure>`,
})
export class ColumnsComponent implements OnChanges {
  readonly W = 800; readonly H = 260; readonly L = 64; readonly B = 26;
  @Input() points: Point[] = [];
  @Input() title = '';
  @Input() money = false;
  bars: Bar[] = [];
  ticks: { y: number; text: string }[] = [];
  step = 1;
  every = 1;
  on = -1;
  ngOnChanges(): void {
    const top = 10;
    const base = this.H - this.B;
    const max = Math.max(...this.points.map((p) => p.value), 1);
    const rough = max / 4;
    const power = 10 ** Math.floor(Math.log10(rough));
    const size = Math.max([1, 2, 2.5, 5, 10].find((m) => m * power >= rough)! * power, this.money ? 0 : 1);
    const lines = Math.ceil(max / size);
    const y = (v: number) => base - (v / (lines * size)) * (base - top);
    const short = new Intl.NumberFormat(environment.locale, { notation: 'compact', maximumFractionDigits: 1 });
    this.ticks = Array.from({ length: lines + 1 }, (_, i) => ({ y: y(i * size), text: short.format(i * size) }));
    this.step = (this.W - this.L) / Math.max(this.points.length, 1);
    this.every = Math.ceil(this.points.length / 9);
    const w = Math.max(1.5, Math.min(24, this.step - 2));
    this.bars = this.points.map((p, i) => {
      const cx = this.L + (i + 0.5) * this.step;
      const h = base - y(p.value);
      const r = Math.min(4, h, w / 2);
      const [x0, x1, t] = [cx - w / 2, cx + w / 2, base - h];
      return { ...p, x: cx, y: t, h, path: h ? `M${x0} ${base}V${t + r}Q${x0} ${t} ${x0 + r} ${t}H${x1 - r}Q${x1} ${t} ${x1} ${t + r}V${base}Z` : '' };
    });
  }
}

/** Compares named amounts. Each bar carries its own label and number. */
@Component({
  selector: 'app-bars',
  template: `<dl class="bars"><div *ngFor="let p of points"><dt>{{ p.label }}</dt><dd><span class="bar" [style.width.%]="max ? (p.value / max) * 75 : 0"></span>{{ money ? (p.value | money) : p.value }}<small class="muted" *ngIf="p.note"> {{ p.note }}</small></dd></div></dl>`,
})
export class BarsComponent {
  @Input() points: Point[] = [];
  @Input() money = false;
  get max(): number { return Math.max(...this.points.map((p) => p.value), 0); }
}

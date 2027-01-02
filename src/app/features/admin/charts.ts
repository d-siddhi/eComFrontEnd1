import { Component, Input, OnChanges } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface Point { label: string; value: number; note?: string; color?: string; }
export interface Series { name: string; color: string; values: number[]; }
interface Bar extends Point { x: number; y: number; h: number; path: string; }

const short = new Intl.NumberFormat(environment.locale, { notation: 'compact', maximumFractionDigits: 1 });

/** Round gridline values for a chart, and the height at which each value is drawn. */
function scale(values: number[], money: boolean, top: number, base: number) {
  const max = Math.max(...values, 1);
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const size = Math.max([1, 2, 2.5, 5, 10].find((m) => m * power >= rough)! * power, money ? 0 : 1);
  const lines = Math.ceil(max / size);
  const y = (v: number) => base - (v / (lines * size)) * (base - top);
  return { y, ticks: Array.from({ length: lines + 1 }, (_, i) => ({ y: y(i * size), text: short.format(i * size) })) };
}
/** A column with a flat foot and a rounded top. */
function column(cx: number, w: number, top: number, base: number, round = 4): string {
  const h = base - top;
  if (h <= 0) return '';
  const r = Math.min(round, h, w / 2);
  const [x0, x1] = [cx - w / 2, cx + w / 2];
  return `M${x0} ${base}V${top + r}Q${x0} ${top} ${x0 + r} ${top}H${x1 - r}Q${x1} ${top} ${x1} ${top + r}V${base}Z`;
}

/** One series of values over time. The exact numbers are always in the table beside it. */
@Component({
  selector: 'app-columns',
  template: `
    <figure class="chart" (mouseleave)="on = -1"><svg [attr.viewBox]="'0 0 ' + width + ' ' + H" role="img" [attr.aria-label]="title">
      <g *ngFor="let t of ticks"><line [attr.x1]="L" [attr.x2]="width" [attr.y1]="t.y" [attr.y2]="t.y" class="grid" /><text [attr.x]="L - 8" [attr.y]="t.y + 4" text-anchor="end">{{ t.text }}</text></g>
      <g *ngFor="let b of bars; let i = index" (mouseenter)="on = i"><rect [attr.x]="L + i * step" y="0" [attr.width]="step" [attr.height]="H - B" fill="transparent" /><path [attr.d]="b.path" class="mark" [style.fill]="color" [class.dim]="on >= 0 && on !== i" /><text *ngIf="i % every === 0" [attr.x]="L + (i + 0.5) * step" [attr.y]="H - 6" text-anchor="middle">{{ b.label }}</text></g></svg>
      <div class="tip" *ngIf="bars[on] as b" [style.left.%]="(b.x / width) * 100" [style.top.%]="(b.y / H) * 100"><strong>{{ money ? (b.value | money) : b.value }}</strong>{{ b.label }}<ng-container *ngIf="b.note">, {{ b.note }}</ng-container></div></figure>`,
})
export class ColumnsComponent implements OnChanges {
  readonly H = 260; readonly L = 64; readonly B = 26;
  /** Width of the drawing. Use less for a narrow place, so the text stays readable. */
  @Input() width = 800;
  @Input() points: Point[] = [];
  @Input() title = '';
  @Input() money = false;
  @Input() color = '';
  bars: Bar[] = [];
  ticks: { y: number; text: string }[] = [];
  step = 1;
  every = 1;
  on = -1;
  ngOnChanges(): void {
    const base = this.H - this.B;
    const { y, ticks } = scale(this.points.map((p) => p.value), this.money, 10, base);
    this.ticks = ticks;
    this.step = (this.width - this.L) / Math.max(this.points.length, 1);
    this.every = Math.ceil(this.points.length / Math.floor((this.width - this.L) / 80));
    const w = Math.max(1.5, Math.min(24, this.step - 2));
    this.bars = this.points.map((p, i) => {
      const cx = this.L + (i + 0.5) * this.step;
      return { ...p, x: cx, y: y(p.value), h: base - y(p.value), path: column(cx, w, y(p.value), base) };
    });
  }
}

/** Compares named amounts. Each bar carries its own label and number. */
@Component({
  selector: 'app-bars',
  template: `<dl class="bars"><div *ngFor="let p of points"><dt>{{ p.label }}</dt><dd><span class="bar" [style.background]="p.color" [style.width.%]="max ? (p.value / max) * 68 : 0"></span>{{ money ? (p.value | money) : (p.value | number) }}<small class="muted" *ngIf="p.note"> {{ p.note }}</small></dd></div></dl>`,
})
export class BarsComponent {
  @Input() points: Point[] = [];
  @Input() money = false;
  get max(): number { return Math.max(...this.points.map((p) => p.value), 0); }
}

/** A value over time, with the same number of days before it as a dashed line. */
@Component({
  selector: 'app-trend',
  template: `
    <ul class="legend"><li><i class="line" [style.background]="color"></i>{{ now }}</li><li><i class="line dashed"></i>{{ then }}</li></ul>
    <figure class="chart" (mouseleave)="on = -1"><svg [attr.viewBox]="'0 0 ' + width + ' ' + H" role="img" [attr.aria-label]="title">
      <g *ngFor="let t of ticks"><line [attr.x1]="L" [attr.x2]="width" [attr.y1]="t.y" [attr.y2]="t.y" class="grid" /><text [attr.x]="L - 8" [attr.y]="t.y + 4" text-anchor="end">{{ t.text }}</text></g>
      <path [attr.d]="area" [style.fill]="color" class="area" /><path [attr.d]="beforeLine" class="trend before" /><path [attr.d]="line" [style.stroke]="color" class="trend" />
      <g *ngIf="dots[on] as d"><line [attr.x1]="d.x" [attr.x2]="d.x" y1="10" [attr.y2]="H - B" class="cross" /><circle [attr.cx]="d.x" [attr.cy]="d.y" r="5" [style.fill]="color" class="dot" /></g>
      <g *ngFor="let d of dots; let i = index" (mouseenter)="on = i"><rect [attr.x]="d.x - step / 2" y="0" [attr.width]="step" [attr.height]="H - B" fill="transparent" /><text *ngIf="i % every === 0" [attr.x]="d.x" [attr.y]="H - 6" text-anchor="middle">{{ d.label }}</text></g></svg>
      <div class="tip" *ngIf="dots[on] as d" [style.left.%]="tipLeft(d.x)" [style.top.%]="(d.y / H) * 100"><strong>{{ d.value | money }}</strong>{{ d.note || d.label }}<br />Before: {{ before[on] | money }}</div></figure>`,
})
export class TrendComponent implements OnChanges {
  readonly H = 380; readonly L = 64; readonly B = 26;
  @Input() width = 760;
  @Input() points: Point[] = [];
  @Input() before: number[] = [];
  @Input() color = '';
  @Input() title = '';
  @Input() now = '';
  @Input() then = '';
  ticks: { y: number; text: string }[] = [];
  dots: (Point & { x: number; y: number })[] = [];
  line = ''; beforeLine = ''; area = '';
  step = 1; every = 1; on = -1;
  ngOnChanges(): void {
    this.on = -1;
    const base = this.H - this.B;
    const { y, ticks } = scale([...this.points.map((p) => p.value), ...this.before], true, 10, base);
    this.ticks = ticks;
    this.step = (this.width - this.L - 20) / Math.max(this.points.length, 1);
    this.every = Math.ceil(this.points.length / Math.floor((this.width - this.L) / 80));
    const x = (i: number) => this.L + 10 + (i + 0.5) * this.step;
    const path = (values: number[]) => values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
    this.dots = this.points.map((p, i) => ({ ...p, x: x(i), y: y(p.value) }));
    this.line = path(this.points.map((p) => p.value));
    this.beforeLine = path(this.before);
    this.area = this.line && `${this.line}L${x(this.points.length - 1)} ${base}L${x(0)} ${base}Z`;
  }
  /** Keeps the tip inside the chart at both ends. */
  tipLeft(x: number): number { return Math.min(88, Math.max(12, (x / this.width) * 100)); }
}

/** Parts of one total over time, stacked in columns. */
@Component({
  selector: 'app-stack',
  template: `
    <ul class="legend"><li *ngFor="let s of series"><i [style.background]="s.color"></i>{{ s.name }}</li></ul>
    <figure class="chart" (mouseleave)="on = -1"><svg [attr.viewBox]="'0 0 ' + width + ' ' + H" role="img" [attr.aria-label]="title">
      <g *ngFor="let t of ticks"><line [attr.x1]="L" [attr.x2]="width" [attr.y1]="t.y" [attr.y2]="t.y" class="grid" /><text [attr.x]="L - 8" [attr.y]="t.y + 4" text-anchor="end">{{ t.text }}</text></g>
      <g *ngFor="let c of columns; let i = index" (mouseenter)="on = i"><rect [attr.x]="L + i * step" y="0" [attr.width]="step" [attr.height]="H - B" fill="transparent" /><path *ngFor="let p of c.parts" [attr.d]="p.path" [style.fill]="p.color" class="mark" [class.dim]="on >= 0 && on !== i" /><text *ngIf="i % every === 0" [attr.x]="c.x" [attr.y]="H - 6" text-anchor="middle">{{ labels[i] }}</text></g></svg>
      <div class="tip" *ngIf="columns[on] as c" [style.left.%]="(c.x / width) * 100" [style.top.%]="(c.y / H) * 100"><strong>{{ labels[on] }}</strong><span *ngFor="let s of series">{{ s.name }}: {{ s.values[on] }}<br /></span></div></figure>`,
})
export class StackComponent implements OnChanges {
  readonly H = 240; readonly L = 40; readonly B = 26;
  @Input() width = 520;
  @Input() series: Series[] = [];
  @Input() labels: string[] = [];
  @Input() title = '';
  ticks: { y: number; text: string }[] = [];
  columns: { x: number; y: number; parts: { path: string; color: string }[] }[] = [];
  step = 1; every = 1; on = -1;
  ngOnChanges(): void {
    this.on = -1;
    const base = this.H - this.B;
    const totals = this.labels.map((_, i) => this.series.reduce((t, s) => t + s.values[i], 0));
    const { y, ticks } = scale(totals, false, 10, base);
    this.ticks = ticks;
    this.step = (this.width - this.L) / Math.max(this.labels.length, 1);
    this.every = Math.ceil(this.labels.length / Math.floor((this.width - this.L) / 80));
    const w = Math.max(1.5, Math.min(24, this.step - 2));
    this.columns = totals.map((total, i) => {
      const x = this.L + (i + 0.5) * this.step;
      let sum = 0;
      const parts = this.series.filter((s) => s.values[i]).map((s) => {
        const foot = y(sum) - (sum ? 2 : 0); // a small gap between the parts
        sum += s.values[i];
        return { color: s.color, path: column(x, w, y(sum), foot, sum === total ? 4 : 0) };
      });
      return { x, y: y(total), parts };
    });
  }
}

/** Shares of a whole. The list beside the ring carries every name, number and percentage. */
@Component({
  selector: 'app-donut',
  template: `
    <div class="donut"><svg viewBox="0 0 120 120" role="img" [attr.aria-label]="title" (mouseleave)="on = -1"><circle *ngIf="!total" cx="60" cy="60" r="46" class="empty" />
        <circle *ngFor="let p of parts; let i = index" cx="60" cy="60" r="46" transform="rotate(-90 60 60)" [style.stroke]="p.color" [attr.stroke-dasharray]="p.dash" [attr.stroke-dashoffset]="p.offset" [class.dim]="on >= 0 && on !== i" (mouseenter)="on = i" />
        <text x="60" y="60" text-anchor="middle" class="big">{{ (parts[on]?.value ?? total) | number }}</text><text x="60" y="75" text-anchor="middle">{{ parts[on]?.label ?? unit }}</text></svg>
      <dl><div *ngFor="let p of parts; let i = index" (mouseenter)="on = i" (mouseleave)="on = -1"><dt><i [style.background]="p.color"></i>{{ p.label }}</dt><dd><b>{{ p.value | number }}</b> <span class="muted">{{ p.percent }}</span></dd></div></dl></div>`,
})
export class DonutComponent implements OnChanges {
  @Input() points: Point[] = [];
  @Input() title = '';
  @Input() unit = '';
  parts: (Point & { dash: string; offset: number; percent: string })[] = [];
  total = 0;
  on = -1;
  ngOnChanges(): void {
    this.on = -1;
    this.total = this.points.reduce((t, p) => t + p.value, 0);
    const around = 2 * Math.PI * 46;
    const gap = this.points.filter((p) => p.value).length > 1 ? 1.5 : 0;
    let start = 0;
    this.parts = this.points.map((p) => {
      const share = this.total ? p.value / this.total : 0;
      const length = share ? Math.max(share * around - gap, 0.5) : 0;
      const part = { ...p, dash: `${length} ${around - length}`, offset: -start, percent: share > 0 && share < 0.01 ? 'under 1%' : `${Math.round(share * 100)}%` };
      start += share * around;
      return part;
    });
  }
}

/** A tiny line that shows only the direction of a number. */
@Component({ selector: 'app-spark', template: `<svg viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path [attr.d]="area" [style.fill]="color" class="area" /><path [attr.d]="line" [style.stroke]="color" class="trend" /></svg>` })
export class SparkComponent implements OnChanges {
  @Input() values: number[] = [];
  @Input() color = '';
  line = ''; area = '';
  ngOnChanges(): void {
    const max = Math.max(...this.values, 1);
    this.line = this.values.map((v, i) => `${i ? 'L' : 'M'}${((i / Math.max(this.values.length - 1, 1)) * 100).toFixed(1)} ${(26 - (v / max) * 23).toFixed(1)}`).join('');
    this.area = this.line && `${this.line}L100 28L0 28Z`;
  }
}

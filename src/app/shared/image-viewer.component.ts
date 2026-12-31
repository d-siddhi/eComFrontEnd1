import { AfterViewInit, Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';

const MAX = 5;

/** Photos on the whole screen. Zoom with the buttons, wheel, pinch, keyboard or a click, and drag to move around. */
@Component({
  selector: 'app-image-viewer',
  template: `
    <dialog #dialog class="viewer" (cancel)="$event.preventDefault(); close()" (keydown)="key($event)" [attr.aria-label]="'Photos of ' + name">
      <header><strong>{{ name }}</strong><span class="muted" *ngIf="images.length > 1">{{ index + 1 }} of {{ images.length }}</span>
        <div class="zoom" role="group" aria-label="Zoom"><button type="button" class="icon-btn" (click)="zoom(1 / 1.5)" [disabled]="scale <= 1" aria-label="Zoom out"><app-icon name="minus"></app-icon></button>
          <button type="button" class="level" (click)="reset()" [disabled]="scale === 1" aria-label="Show the whole photo"><output>{{ scale * 100 | number: '1.0-0' }}%</output></button>
          <button type="button" class="icon-btn" (click)="zoom(1.5)" [disabled]="scale >= max" aria-label="Zoom in"><app-icon name="plus"></app-icon></button></div>
        <button type="button" class="icon-btn" (click)="close()" aria-label="Close"><app-icon name="close"></app-icon></button></header>
      <div class="stage" #stage [class.zoomed]="scale > 1" [class.moving]="fingers.size" (wheel)="wheel($event)" (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="up($event)" (pointercancel)="up($event)">
        <app-photo #photo [url]="images[index]" [alt]="name" [seed]="name" [style.transform]="'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')'"></app-photo></div>
      <ng-container *ngIf="images.length > 1"><button type="button" class="step left" (click)="go(-1)" aria-label="Previous photo"><app-icon name="left" [size]="26"></app-icon></button><button type="button" class="step right" (click)="go(1)" aria-label="Next photo"><app-icon name="right" [size]="26"></app-icon></button>
        <div class="strip"><button type="button" *ngFor="let i of images; let n = index" [class.on]="n === index" [attr.aria-current]="n === index" (click)="show(n)" [attr.aria-label]="'Photo ' + (n + 1)"><app-photo [url]="i" [seed]="name"></app-photo></button></div></ng-container>
    </dialog>`,
})
export class ImageViewerComponent implements AfterViewInit {
  @Input() images: string[] = [];
  @Input() index = 0;
  @Input() name = '';
  @Output() indexChange = new EventEmitter<number>();
  @Output() closed = new EventEmitter<void>();
  @ViewChild('dialog') dialog!: ElementRef<HTMLDialogElement>;
  @ViewChild('stage') stage!: ElementRef<HTMLElement>;
  @ViewChild('photo', { read: ElementRef }) photo!: ElementRef<HTMLElement>;
  readonly max = MAX;
  scale = 1;
  x = 0;
  y = 0;
  readonly fingers = new Map<number, { x: number; y: number }>();
  /** How far a press has moved, to tell a click from a drag. */
  private travelled = { x: 0, y: 0, far: false };

  /** Opens already enlarged: whoever clicks a photo wants to see it closer. */
  ngAfterViewInit(): void { this.dialog.nativeElement.showModal(); setTimeout(() => this.zoom(2)); }
  /** Closing the dialog before it is removed gives the focus back to the photo that was clicked. */
  close(): void { this.dialog.nativeElement.close(); this.closed.emit(); }

  show(n: number): void { this.index = (n + this.images.length) % this.images.length; this.reset(); this.indexChange.emit(this.index); }
  go(by: number): void { this.show(this.index + by); }
  reset(): void { this.scale = 1; this.x = this.y = 0; }

  /** Zooms while keeping the point under the cursor still. The point is measured from the middle of the stage. */
  zoom(by: number, at = { x: 0, y: 0 }): void {
    const next = Math.min(MAX, Math.max(1, this.scale * by));
    const change = next / this.scale;
    this.scale = next;
    this.place(at.x - (at.x - this.x) * change, at.y - (at.y - this.y) * change);
  }
  wheel(e: WheelEvent): void { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, this.from(e)); }
  key(e: KeyboardEvent): void {
    const actions: Record<string, () => void> = { '+': () => this.zoom(1.5), '=': () => this.zoom(1.5), '-': () => this.zoom(1 / 1.5), '0': () => this.reset(), ...(this.images.length > 1 && { ArrowLeft: () => this.go(-1), ArrowRight: () => this.go(1) }) };
    if (actions[e.key] && !e.ctrlKey && !e.metaKey) { e.preventDefault(); actions[e.key](); }
  }

  down(e: PointerEvent): void {
    if (e.button) return;
    this.stage.nativeElement.setPointerCapture(e.pointerId);
    if (!this.fingers.size) this.travelled = { x: 0, y: 0, far: false };
    this.fingers.set(e.pointerId, this.from(e));
  }
  move(e: PointerEvent): void {
    const before = this.fingers.get(e.pointerId);
    if (!before) return;
    const now = this.from(e);
    const other = [...this.fingers].find(([id]) => id !== e.pointerId)?.[1];
    this.fingers.set(e.pointerId, now);
    if (other) {
      this.travelled.far = true;
      const apart = (p: { x: number; y: number }) => Math.hypot(p.x - other.x, p.y - other.y) || 1;
      this.zoom(apart(now) / apart(before), { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 });
      return;
    }
    const t = this.travelled;
    t.x += now.x - before.x;
    t.y += now.y - before.y;
    if (Math.hypot(t.x, t.y) > 6) t.far = true;
    if (this.scale > 1) this.place(this.x + now.x - before.x, this.y + now.y - before.y);
  }
  up(e: PointerEvent): void {
    if (!this.fingers.delete(e.pointerId) || this.fingers.size || e.type === 'pointercancel') return;
    const t = this.travelled;
    if (!t.far) { if (this.scale > 1) this.reset(); else this.zoom(2.5, this.from(e)); }
    else if (this.scale === 1 && this.images.length > 1 && Math.abs(t.x) > 60 && Math.abs(t.x) > Math.abs(t.y)) this.go(t.x < 0 ? 1 : -1);
  }

  /** Never lets the photo be dragged off the screen. */
  private place(x: number, y: number): void {
    const [stage, photo] = [this.stage.nativeElement, this.photo.nativeElement];
    const keep = (value: number, size: number, room: number) => { const most = Math.max(0, (size * this.scale - room) / 2); return Math.min(most, Math.max(-most, value)); };
    this.x = keep(x, photo.offsetWidth, stage.clientWidth);
    this.y = keep(y, photo.offsetHeight, stage.clientHeight);
  }
  private from(e: MouseEvent): { x: number; y: number } {
    const box = this.stage.nativeElement.getBoundingClientRect();
    return { x: e.clientX - box.left - box.width / 2, y: e.clientY - box.top - box.height / 2 };
  }
}

import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, HostListener, Input, OnChanges, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { PhotosService } from '../core/photos.service';
import { FilePipe } from './pipes';

/** A small photo that opens large when clicked. Without a photo there is nothing to enlarge, so it is only a drawing. */
@Component({
  selector: 'app-zoom-photo', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="zoom-photo" *ngIf="url; else drawn" (click)="photos.open(images?.length ? images! : [url], name || 'Photo', index)" [attr.aria-label]="'Zoom ' + (name || 'photo')"><app-photo [url]="url" [seed]="name"></app-photo></button>
    <ng-template #drawn><app-photo [seed]="name"></app-photo></ng-template>`,
})
export class ZoomPhotoComponent {
  @Input() url?: string | null;
  @Input() name = '';
  /** All the photos to move between, with the place of this one. */
  @Input() images?: string[];
  @Input() index = 0;
  constructor(public photos: PhotosService) {}
}

const BEATS = 4;
let made = 0;

/**
 * The photos of one product, changing by themselves while they are on the screen.
 * Neighbours take turns, so a page full of products never changes all at once.
 */
@Component({
  selector: 'app-moving-photo', changeDetection: ChangeDetectionStrategy.OnPush, host: { class: 'moving-photo' },
  template: `<app-photo *ngFor="let url of shown" [class.on]="url === current" [url]="url" [seed]="name"></app-photo>`,
})
export class MovingPhotoComponent implements OnInit, OnChanges, OnDestroy {
  @Input() images: string[] = [];
  @Input() name = '';
  current = '';
  /** Only photos that have had their turn, so a page does not load every photo at once. */
  shown: string[] = [];
  private turn = made++ % BEATS;
  private resting = false;
  private beats?: Subscription;
  private watcher?: IntersectionObserver;
  constructor(private photos: PhotosService, private host: ElementRef<HTMLElement>, private changes: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.watcher = new IntersectionObserver(([e]) => {
      this.beats?.unsubscribe();
      if (e.isIntersecting && this.images.length > 1) this.beats = this.photos.beat$.subscribe(() => { if (++this.turn % BEATS === 0 && !this.resting) this.next(); });
    });
    this.watcher.observe(this.host.nativeElement);
  }
  ngOnChanges(): void {
    // A page that reloads its data passes the same photos again; that must not restart them.
    if (this.current && this.images.includes(this.current)) return;
    this.current = this.images[0] ?? '';
    this.shown = [this.current];
  }
  ngOnDestroy(): void { this.beats?.unsubscribe(); this.watcher?.disconnect(); }
  @HostListener('mouseenter') pause(): void { this.resting = true; }
  @HostListener('mouseleave') resume(): void { this.resting = false; }

  /** Fades to the next photo once it has loaded. One that cannot be loaded is left out. */
  next(): void {
    const url = this.images[(this.images.indexOf(this.current) + 1) % this.images.length];
    const show = () => { this.current = url; this.changes.markForCheck(); };
    if (this.shown.includes(url)) { show(); return; }
    const image = new Image();
    image.onload = () => { if (this.images.includes(url)) { this.shown = [...this.shown, url]; show(); } };
    image.onerror = () => (this.images = this.images.filter((i) => i !== url));
    image.src = new FilePipe().transform(url);
  }
}

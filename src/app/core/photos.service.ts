import { Injectable } from '@angular/core';
import { BehaviorSubject, timer } from 'rxjs';
import { filter, share } from 'rxjs/operators';

export interface PhotoView { images: string[]; name: string; index: number; moved?: (index: number) => void; }
const KEY = 'haat.still';

/** The photo viewer every page shares, and whether photos may change by themselves. */
@Injectable({ providedIn: 'root' })
export class PhotosService {
  readonly view$ = new BehaviorSubject<PhotoView | null>(null);
  /** Off when the visitor chose so, or asked their device for less motion. */
  readonly moving$ = new BehaviorSubject(localStorage.getItem(KEY) ? localStorage.getItem(KEY) === 'no' : !matchMedia('(prefers-reduced-motion: reduce)').matches);
  /** One clock for all photos. It runs only while something listens, and is silent when nobody could see a change. */
  readonly beat$ = timer(1500, 1500).pipe(share(), filter(() => this.moving$.value && !this.view$.value && !document.hidden));

  open(images: string[], name: string, index = 0, moved?: PhotoView['moved']): void { this.view$.next({ images, name, index: Math.max(0, index), moved }); }
  close(): void { this.view$.next(null); }
  toggle(): void {
    const moving = !this.moving$.value;
    localStorage.setItem(KEY, moving ? 'no' : 'yes');
    this.moving$.next(moving);
  }
}

import { discardPeriodicTasks, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { PhotosService } from '../core/photos.service';
import { MovingPhotoComponent } from './photos.component';
import { SharedModule } from './shared.module';

describe('photos', () => {
  let photos: PhotosService;
  beforeEach(() => {
    localStorage.removeItem('haat.still');
    TestBed.configureTestingModule({ imports: [RouterTestingModule, SharedModule] });
    photos = TestBed.inject(PhotosService);
    photos.moving$.next(true);
  });
  afterEach(() => localStorage.removeItem('haat.still'));

  it('keeps photos still while the viewer is open or when asked to, and remembers the choice', fakeAsync(() => {
    let beats = 0;
    const listening = photos.beat$.subscribe(() => beats++);
    tick(3000);
    expect(beats).toBe(2);
    photos.open(['a'], 'Lamp');
    tick(3000);
    photos.close();
    photos.toggle();
    tick(3000);
    expect(beats).toBe(2);
    expect(localStorage.getItem('haat.still')).toBe('yes');
    photos.toggle();
    tick(1500);
    expect(beats).toBe(3);
    listening.unsubscribe();
    discardPeriodicTasks();
  }));

  it('goes round the photos and leaves out one that cannot be loaded', async () => {
    const pixel = (n: number) => `data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='${n}' height='1'/>`;
    const card = TestBed.createComponent(MovingPhotoComponent);
    Object.assign(card.componentInstance, { images: [pixel(1), 'data:image/png,broken', pixel(2)], name: 'Lamp' });
    card.componentInstance.ngOnChanges();
    const move = async () => { card.componentInstance.next(); await new Promise((r) => setTimeout(r, 60)); };
    await move();
    expect(card.componentInstance.images.length).toBe(2);
    await move();
    expect(card.componentInstance.current).toBe(pixel(2));
    await move();
    expect(card.componentInstance.current).toBe(pixel(1));
  });
});

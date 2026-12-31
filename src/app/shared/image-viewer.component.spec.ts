import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { ImageViewerComponent } from './image-viewer.component';
import { SharedModule } from './shared.module';

describe('ImageViewerComponent', () => {
  let fixture: ComponentFixture<ImageViewerComponent>;
  let viewer: ImageViewerComponent;
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [RouterTestingModule, SharedModule] });
    fixture = TestBed.createComponent(ImageViewerComponent);
    viewer = fixture.componentInstance;
    Object.assign(viewer, { images: ['', ''], name: 'Lamp' });
    fixture.detectChanges();
  });

  it('zooms within limits and returns to the middle at normal size', () => {
    for (let i = 0; i < 10; i++) viewer.zoom(1.5, { x: 50, y: 20 });
    expect(viewer.scale).toBe(viewer.max);
    for (let i = 0; i < 10; i++) viewer.zoom(1 / 1.5);
    expect([viewer.scale, Math.abs(viewer.x), Math.abs(viewer.y)]).toEqual([1, 0, 0]);
  });
  it('goes round the photos and starts each one unzoomed', () => {
    viewer.zoom(2);
    viewer.go(-1);
    expect([viewer.index, viewer.scale]).toEqual([1, 1]);
    viewer.go(1);
    expect(viewer.index).toBe(0);
  });
});

import { HttpClientTestingModule } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { AppComponent } from './app.component';
import { FeedbackService } from './core/feedback.service';
import { SharedModule } from './shared/shared.module';

describe('AppComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [RouterTestingModule, HttpClientTestingModule, SharedModule], declarations: [AppComponent] }));

  it('shows messages raised anywhere in the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    TestBed.inject(FeedbackService).ok('Saved');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.toast').textContent).toContain('Saved');
  });
});

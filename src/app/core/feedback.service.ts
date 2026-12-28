import { Injectable } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';
import { errorMessage } from './api.service';

export interface Toast { id: number; text: string; tone: 'ok' | 'error'; link?: { label: string; url: string }; }
export interface Question { title: string; text?: string; confirm: string; danger?: boolean; reasonLabel?: string; reasonMin?: number; answer: Subject<string | null>; }

/** Short messages and confirmation questions, shown once for the whole app by AppComponent. */
@Injectable({ providedIn: 'root' })
export class FeedbackService {
  readonly toasts$ = new BehaviorSubject<Toast[]>([]);
  readonly question$ = new BehaviorSubject<Question | null>(null);
  private nextId = 1;

  ok(text: string, link?: Toast['link']): void { this.show({ id: this.nextId++, text, tone: 'ok', link }, 5000); }
  error(err: unknown): void { this.show({ id: this.nextId++, text: typeof err === 'string' ? err : errorMessage(err), tone: 'error' }, 8000); }
  dismiss(id: number): void { this.toasts$.next(this.toasts$.value.filter((t) => t.id !== id)); }

  /** Emits once if the user agrees (with their reason, if one was asked for) and completes silently otherwise. */
  ask(q: Omit<Question, 'answer'>): Subject<string> {
    const answer = new Subject<string | null>();
    const agreed = new Subject<string>();
    answer.subscribe((value) => {
      this.question$.next(null);
      if (value !== null) agreed.next(value);
      agreed.complete();
    });
    this.question$.next({ ...q, answer });
    return agreed;
  }
  private show(toast: Toast, ms: number): void {
    this.toasts$.next([...this.toasts$.value.slice(-2), toast]);
    setTimeout(() => this.dismiss(toast.id), ms);
  }
}

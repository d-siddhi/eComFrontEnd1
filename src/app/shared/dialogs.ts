import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnInit, Output, ViewChild } from '@angular/core';
import { UntypedFormGroup } from '@angular/forms';
import { Observable } from 'rxjs';
import { applyErrors } from '../core/api.service';
import { FeedbackService, Question } from '../core/feedback.service';
import { buildForm, Field, readForm, visibleFields } from './fields';

/** The browser's own modal dialog: it keeps focus inside and closes with Escape. */
@Component({
  selector: 'app-dialog',
  template: `
    <dialog #dialog [class.drawer]="drawer" (cancel)="$event.preventDefault(); closed.emit()" aria-labelledby="dialog-title">
      <header><h2 id="dialog-title">{{ title }}</h2><button type="button" class="icon-btn" (click)="closed.emit()" aria-label="Close"><app-icon name="close"></app-icon></button></header>
      <ng-content></ng-content>
    </dialog>`,
})
export class DialogComponent implements AfterViewInit {
  @Input() title = '';
  @Input() drawer = false;
  @Output() closed = new EventEmitter<void>();
  @ViewChild('dialog') dialog!: ElementRef<HTMLDialogElement>;
  ngAfterViewInit(): void { this.dialog.nativeElement.showModal(); }
}

export interface FormPanel {
  title: string;
  intro?: string;
  fields: Field[];
  /** The record being edited. Without it, the form creates something new. */
  value?: any;
  submit: string;
  danger?: boolean;
  done?: string;
  run: (body: Record<string, any>) => Observable<any>;
}

/** A form in a side panel. Keeps the entered values when the server refuses them. */
@Component({
  selector: 'app-form-panel',
  template: `
    <app-dialog [title]="panel.title" [drawer]="true" (closed)="closed.emit()">
      <form (ngSubmit)="save()" novalidate>
        <div class="dialog-body"><p *ngIf="panel.intro">{{ panel.intro }}</p><app-fields [fields]="fields" [form]="form"></app-fields></div>
        <footer><p class="form-error" *ngIf="error" role="alert">{{ error }}</p>
          <button type="button" class="btn" (click)="closed.emit()">Cancel</button>
          <button class="btn primary" [class.danger]="panel.danger" [disabled]="busy">{{ busy ? 'Saving' : panel.submit }}</button></footer>
      </form>
    </app-dialog>`,
})
export class FormPanelComponent implements OnInit {
  @Input() panel!: FormPanel;
  @Output() closed = new EventEmitter<void>();
  @Output() saved = new EventEmitter<any>();
  fields: Field[] = [];
  form!: UntypedFormGroup;
  busy = false;
  error = '';
  constructor(private feedback: FeedbackService) {}

  ngOnInit(): void {
    this.fields = visibleFields(this.panel.fields, !!this.panel.value);
    this.form = buildForm(this.fields, this.panel.value);
  }
  save(): void {
    this.form.markAllAsTouched();
    // Server messages describe the previous attempt, so check again from scratch.
    Object.values(this.form.controls).forEach((c) => c.updateValueAndValidity());
    if (this.form.invalid) { this.error = 'Please check the highlighted fields.'; return; }
    const body = readForm(this.fields, this.form, this.panel.value);
    if (this.panel.value && !Object.keys(body).length) { this.closed.emit(); return; }
    this.busy = true;
    this.error = '';
    this.panel.run(body).subscribe({
      next: (r) => { this.feedback.ok(this.panel.done ?? 'Saved'); this.saved.emit(r); },
      error: (err) => { this.busy = false; this.error = applyErrors(this.form, err); },
    });
  }
}

/** Asks for confirmation, optionally with a written reason. */
@Component({
  selector: 'app-confirm',
  template: `
    <app-dialog [title]="question.title" (closed)="question.answer.next(null)">
      <form (ngSubmit)="agree()">
        <div class="dialog-body"><p *ngIf="question.text">{{ question.text }}</p>
          <app-field *ngIf="question.reasonLabel" [label]="question.reasonLabel"><textarea rows="3" name="reason" [(ngModel)]="reason"></textarea></app-field>
          <small class="field-error" *ngIf="tried && short">Write at least {{ question.reasonMin || 1 }} characters</small></div>
        <footer><button type="button" class="btn" (click)="question.answer.next(null)">Go back</button>
          <button class="btn primary" [class.danger]="question.danger">{{ question.confirm }}</button></footer>
      </form>
    </app-dialog>`,
})
export class ConfirmComponent {
  @Input() question!: Question;
  reason = '';
  tried = false;
  get short(): boolean { return !!this.question.reasonLabel && this.reason.trim().length < (this.question.reasonMin ?? 1); }
  agree(): void {
    this.tried = true;
    if (!this.short) this.question.answer.next(this.reason.trim());
  }
}

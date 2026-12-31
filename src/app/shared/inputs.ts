import { ChangeDetectorRef, Component, ElementRef, forwardRef, Input, OnInit } from '@angular/core';
import { AbstractControl, ControlValueAccessor, NG_VALUE_ACCESSOR, UntypedFormGroup } from '@angular/forms';
import { isObservable, Observable, of, Subject } from 'rxjs';
import { catchError, debounceTime, switchMap } from 'rxjs/operators';
import { ApiService, errorMessage } from '../core/api.service';
import { Option } from '../core/models';
import { Field } from './fields';

export function controlError(c: AbstractControl | null | undefined): string {
  if (!c || c.valid || !c.touched || !c.errors) return '';
  const e = c.errors;
  if (e['server']) return e['server'];
  if (e['required']) return 'This is required';
  if (e['email']) return 'Enter an email address such as name@example.com';
  if (e['min']) return `Must be at least ${e['min'].min}`;
  if (e['max']) return `Must be at most ${e['max'].max}`;
  if (e['minlength']) return `Use at least ${e['minlength'].requiredLength} characters`;
  return 'Check this value';
}

/** Label, hint and error around a projected input. */
@Component({
  selector: 'app-field',
  template: `
    <label class="field" [class.invalid]="error">
      <span class="field-label">{{ label }} <em *ngIf="optional">optional</em></span>
      <ng-content></ng-content>
      <small class="hint" *ngIf="hint && !error">{{ hint }}</small>
      <small class="field-error" *ngIf="error">{{ error }}</small>
    </label>`,
})
export class FieldComponent {
  @Input() label = '';
  @Input() hint?: string;
  @Input() optional = false;
  @Input() control?: AbstractControl | null;
  get error(): string { return controlError(this.control); }
}

/** Wraps a password input with a button that shows or hides what was typed. */
@Component({
  selector: 'app-secret',
  template: `<ng-content></ng-content>
    <button type="button" class="icon-btn" (click)="toggle()" [attr.aria-label]="shown ? 'Hide password' : 'Show password'" [title]="shown ? 'Hide password' : 'Show password'"><app-icon [name]="shown ? 'eyeOff' : 'eye'"></app-icon></button>`,
})
export class SecretComponent {
  shown = false;
  constructor(private host: ElementRef<HTMLElement>) {}
  toggle(): void {
    this.shown = !this.shown;
    this.host.nativeElement.querySelector('input')!.type = this.shown ? 'text' : 'password';
  }
}

abstract class ValueInput<T> implements ControlValueAccessor {
  value!: T;
  disabled = false;
  protected changed: (v: T) => void = () => undefined;
  protected touched: () => void = () => undefined;
  writeValue(v: T): void { this.value = v; }
  registerOnChange(fn: (v: T) => void): void { this.changed = fn; }
  registerOnTouched(fn: () => void): void { this.touched = fn; }
  setDisabledState(d: boolean): void { this.disabled = d; }
  protected set(v: T): void { this.value = v; this.changed(v); this.touched(); }
}

/** One image (a URL) or several (a list of URLs), uploaded through the API. */
@Component({
  selector: 'app-image-input',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ImageInputComponent), multi: true }],
  template: `
    <div class="image-input">
      <div class="thumb" *ngFor="let u of urls; let i = index"><app-zoom-photo [url]="u" name="Uploaded image" [images]="urls" [index]="i"></app-zoom-photo>
        <button type="button" class="icon-btn" (click)="removeAt(i)" aria-label="Remove image"><app-icon name="close" [size]="14"></app-icon></button></div>
      <label class="thumb add" *ngIf="urls.length < limit" [class.busy]="busy">
        <input type="file" accept="image/jpeg,image/png,image/webp" [multiple]="multiple" (change)="pick($event)" [disabled]="busy" />
        <app-icon name="image"></app-icon><span>{{ busy ? 'Uploading' : 'Add image' }}</span></label>
    </div>
    <small class="field-error" *ngIf="error" role="alert">{{ error }}</small>
    <small class="hint" *ngIf="!error">JPG, PNG or WebP, up to 5 MB each</small>`,
})
export class ImageInputComponent extends ValueInput<string | string[]> {
  @Input() multiple = false;
  @Input() max = 5;
  busy = false;
  error = '';
  constructor(private api: ApiService) { super(); }

  get limit(): number { return this.multiple ? this.max : 1; }
  get urls(): string[] { return Array.isArray(this.value) ? this.value : this.value ? [this.value] : []; }
  removeAt(i: number): void { this.save(this.urls.filter((_, n) => n !== i)); }
  pick(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []).slice(0, Math.min(5, this.limit - this.urls.length));
    input.value = '';
    if (!files.length) return;
    this.error = files.some((f) => f.size > 5 * 1024 * 1024) ? 'Each image must be 5 MB or smaller' : '';
    if (this.error) return;
    this.busy = true;
    this.api.upload(files).subscribe({
      next: (urls) => { this.busy = false; this.save([...this.urls, ...urls]); },
      error: (err) => { this.busy = false; this.error = errorMessage(err); },
    });
  }
  private save(urls: string[]): void { this.set(this.multiple ? urls : urls[0] ?? ''); }
}

/** Tick boxes for a short, known list. */
@Component({
  selector: 'app-checklist',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ChecklistComponent), multi: true }],
  template: `
    <div class="checklist">
      <label class="check" *ngFor="let o of options"><input type="checkbox" [checked]="has(o.value)" (change)="toggle(o.value)" /> {{ o.label }}</label>
      <span class="muted" *ngIf="!options?.length">Nothing to choose from yet</span>
    </div>`,
})
export class ChecklistComponent extends ValueInput<any[]> {
  @Input() options: Option[] | null = [];
  has(v: any): boolean { return (this.value ?? []).includes(v); }
  toggle(v: any): void { this.set(this.has(v) ? this.value.filter((x) => x !== v) : [...(this.value ?? []), v]); }
}

/** Searches the API as you type. Holds one id, or a list of ids. */
@Component({
  selector: 'app-picker',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => PickerComponent), multi: true }],
  template: `
    <div class="picker" (focusout)="leave($event)">
      <span class="chip" *ngFor="let id of ids">{{ labels[id] || 'Loading' }}
        <button type="button" (click)="drop(id)" [attr.aria-label]="'Remove ' + (labels[id] || '')"><app-icon name="close" [size]="12"></app-icon></button></span>
      <input *ngIf="!single || !ids.length" type="search" [attr.aria-label]="label" placeholder="Type to search" autocomplete="off" #box (focus)="terms.next(box.value)" (input)="terms.next(box.value)" (keydown.escape)="results = null" />
      <ul *ngIf="results" class="menu">
        <li *ngFor="let o of results"><button type="button" (click)="take(o)">{{ o.label }}</button></li>
        <li class="muted" *ngIf="!results.length">No matches</li>
      </ul>
    </div>`,
})
export class PickerComponent extends ValueInput<any> implements OnInit {
  @Input() search: (q: string) => Observable<Option[]> = () => of([]);
  @Input() resolve?: (id: string) => Observable<Option>;
  @Input() single = false;
  @Input() label = 'Search';
  readonly terms = new Subject<string>();
  labels: Record<string, string> = {};
  results: Option[] | null = null;
  constructor(private host: ElementRef<HTMLElement>, private cdr: ChangeDetectorRef) { super(); }

  get ids(): string[] { return this.single ? (this.value ? [this.value] : []) : this.value ?? []; }
  ngOnInit(): void {
    this.terms.pipe(debounceTime(200), switchMap((q) => this.search(q.trim()).pipe(catchError(() => of([] as Option[])))))
      .subscribe((r) => {
        // The answer may arrive after the user has moved on.
        if (!this.host.nativeElement.contains(document.activeElement)) return;
        this.results = r.filter((o) => !this.ids.includes(o.value));
        this.cdr.markForCheck();
      });
  }
  override writeValue(v: any): void {
    super.writeValue(v);
    // Inputs are not set yet on the first write.
    setTimeout(() => this.ids.filter((id) => !this.labels[id]).forEach((id) =>
      this.resolve?.(id).pipe(catchError(() => of({ value: id, label: 'Unavailable item' }))).subscribe((o) => { this.labels[id] = o.label; this.cdr.markForCheck(); })));
  }
  take(o: Option): void {
    this.labels[o.value] = o.label;
    const box = this.host.nativeElement.querySelector('input');
    if (box) box.value = '';
    this.results = null;
    this.set(this.single ? o.value : [...this.ids, o.value]);
  }
  drop(id: string): void { this.set(this.single ? null : this.ids.filter((x) => x !== id)); }
  leave(e: FocusEvent): void { if (!this.host.nativeElement.contains(e.relatedTarget as Node)) this.results = null; }
}

/** Renders a list of Field descriptions bound to a form. */
@Component({
  selector: 'app-fields',
  template: `
    <div class="fields" [formGroup]="form">
      <ng-container *ngFor="let f of fields">
        <h3 class="field-section" *ngIf="f.section">{{ f.section }}</h3>
        <ng-container [ngSwitch]="f.type">
          <label class="check" *ngSwitchCase="'checkbox'"><input type="checkbox" [formControlName]="f.key" /> <span>{{ f.label }}<small class="hint" *ngIf="f.hint">{{ f.hint }}</small></span></label>
          <div class="field" *ngSwitchCase="'checklist'" role="group" [attr.aria-label]="f.label"><span class="field-label">{{ f.label }}</span>
            <app-checklist [formControlName]="f.key" [options]="stream(f) | async"></app-checklist><ng-container *ngTemplateOutlet="notes; context: { f: f }"></ng-container></div>
          <div class="field" *ngSwitchCase="'picker'"><span class="field-label">{{ f.label }} <em *ngIf="!f.required">optional</em></span>
            <app-picker [formControlName]="f.key" [search]="f.search!" [resolve]="f.resolve" [single]="!!f.single" [label]="f.label"></app-picker><ng-container *ngTemplateOutlet="notes; context: { f: f }"></ng-container></div>
          <div class="field" *ngSwitchCase="'image'"><span class="field-label">{{ f.label }}</span><app-image-input [formControlName]="f.key"></app-image-input><ng-container *ngTemplateOutlet="notes; context: { f: f }"></ng-container></div>
          <div class="field" *ngSwitchCase="'images'"><span class="field-label">{{ f.label }}</span><app-image-input [multiple]="true" [max]="f.max || 5" [formControlName]="f.key"></app-image-input><ng-container *ngTemplateOutlet="notes; context: { f: f }"></ng-container></div>
          <app-field *ngSwitchDefault [class.half]="f.half" [label]="f.label" [hint]="f.hint" [optional]="!f.required" [control]="form.get(f.key)">
            <ng-container [ngSwitch]="f.type">
              <textarea *ngSwitchCase="'textarea'" rows="3" [formControlName]="f.key"></textarea>
              <textarea *ngSwitchCase="'attributes'" rows="3" [formControlName]="f.key" placeholder="Size: M"></textarea>
              <select *ngSwitchCase="'select'" [formControlName]="f.key"><option value="">{{ f.required ? 'Choose' : 'None' }}</option><option *ngFor="let o of stream(f) | async" [ngValue]="o.value">{{ o.label }}</option></select>
              <input *ngSwitchCase="'number'" type="number" step="any" [formControlName]="f.key" />
              <input *ngSwitchCase="'datetime'" type="datetime-local" [formControlName]="f.key" />
              <app-secret *ngSwitchCase="'password'"><input type="password" autocomplete="new-password" [formControlName]="f.key" /></app-secret>
              <input *ngSwitchDefault [type]="f.type === 'email' || f.type === 'date' ? f.type : 'text'" [formControlName]="f.key" />
            </ng-container>
          </app-field>
        </ng-container>
      </ng-container>
    </div>
    <ng-template #notes let-f="f"><small class="field-error" *ngIf="problem(f)">{{ problem(f) }}</small><small class="hint" *ngIf="f.hint && !problem(f)">{{ f.hint }}</small></ng-template>`,
})
export class FieldsComponent {
  @Input() fields: Field[] = [];
  @Input() form!: UntypedFormGroup;
  private streams = new Map<Field, Observable<Option[]>>();
  /** The same observable each time, so change detection does not repeat the request. */
  stream(f: Field): Observable<Option[]> {
    let s = this.streams.get(f);
    if (!s) this.streams.set(f, (s = isObservable(f.options) ? f.options : of(f.options ?? [])));
    return s;
  }
  problem(f: Field): string { return controlError(this.form.get(f.key)); }
}

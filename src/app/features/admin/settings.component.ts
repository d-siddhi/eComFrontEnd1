import { Component, OnInit } from '@angular/core';
import { UntypedFormGroup } from '@angular/forms';
import { ApiService, applyErrors, errorMessage } from '../../core/api.service';
import { toOptions } from '../../core/constants';
import { FeedbackService } from '../../core/feedback.service';
import { buildForm, Field, readForm } from '../../shared/fields';

@Component({
  template: `<h1>Settings</h1><form class="editor" *ngIf="form; else wait" (ngSubmit)="save()" novalidate><app-fields [fields]="fields" [form]="form"></app-fields><p class="form-error" *ngIf="problem" role="alert">{{ problem }}</p><div class="actions sticky"><button class="btn primary" [disabled]="busy">Save settings</button></div></form>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template>`,
})
export class StoreSettingsComponent implements OnInit {
  readonly fields: Field[] = [
    { key: 'storeName', label: 'Store name', required: true, section: 'Store' }, { key: 'supportEmail', label: 'Support email', type: 'email', half: true }, { key: 'supportPhone', label: 'Support phone', half: true }, { key: 'taxRegistrationNumber', label: 'Tax registration number', half: true }, { key: 'timezone', label: 'Time zone', required: true, half: true, hint: 'For example Asia/Kolkata' },
    { key: 'currency', label: 'Currency', required: true, half: true, section: 'Prices and payment', hint: 'Three letters, such as INR' }, { key: 'pricesIncludeTax', label: 'Prices already include tax', type: 'checkbox' }, { key: 'codEnabled', label: 'Accept cash on delivery', type: 'checkbox' }, { key: 'codMaxOrderValue', label: 'Largest cash on delivery order', type: 'number', required: true, min: 0, half: true },
    { key: 'maxQuantityPerItem', label: 'Most units of one item', type: 'number', required: true, min: 1, max: 1000, half: true, section: 'Orders and returns' }, { key: 'reservationMinutes', label: 'Minutes to hold unpaid orders', type: 'number', required: true, min: 1, max: 10080, half: true }, { key: 'returnWindowDays', label: 'Days to return', type: 'number', required: true, min: 0, max: 365, half: true },
    { key: 'customerCancellableStatuses', label: 'Customers can cancel while', type: 'checklist', options: toOptions(['placed', 'confirmed', 'processing', 'packed']) }, { key: 'requireVerifiedEmailToOrder', label: 'Customers must confirm their email before ordering', type: 'checkbox' }, { key: 'autoApproveReviews', label: 'Publish reviews without checking them first', type: 'checkbox' },
  ];
  form?: UntypedFormGroup;
  busy = false;
  problem = '';
  error = '';
  private original: any;
  constructor(private api: ApiService, private feedback: FeedbackService) {}
  ngOnInit(): void { this.load(); }
  load(): void { this.error = ''; this.api.get<any>('/admin/settings').subscribe({ next: (s) => this.show(s), error: (e) => (this.error = errorMessage(e)) }); }
  save(): void {
    const form = this.form!;
    form.markAllAsTouched();
    Object.values(form.controls).forEach((c) => c.updateValueAndValidity());
    if (form.invalid) { this.problem = 'Please check the highlighted fields.'; return; }
    const body = readForm(this.fields, form, this.original);
    // The API does not accept these two as empty.
    for (const k of ['supportEmail', 'supportPhone']) if (body[k] === '') delete body[k];
    if (!Object.keys(body).length) { this.feedback.ok('There is nothing to save'); return; }
    this.busy = true;
    this.problem = '';
    this.api.patch<any>('/admin/settings', body).subscribe({ next: (s) => { this.busy = false; this.show(s); this.feedback.ok('Settings saved'); }, error: (e) => { this.busy = false; this.problem = applyErrors(form, e); } });
  }
  private show(s: any): void { this.original = s; this.form = buildForm(this.fields, s); }
}

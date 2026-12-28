import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { environment } from '../../environments/environment';
import { ApiService, applyErrors } from '../core/api.service';
import { COUNTRIES, INDIAN_STATES } from '../core/constants';
import { Address } from '../core/models';

/** Adds or edits an entry in the customer's address book. */
@Component({
  selector: 'app-address-form',
  template: `
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <div class="fields">
        <app-field class="half" label="Full name" [control]="form.controls.recipientName"><input formControlName="recipientName" autocomplete="name" /></app-field>
        <app-field class="half" label="Phone" [control]="form.controls.phone"><input type="tel" formControlName="phone" autocomplete="tel" /></app-field>
        <app-field label="Address" [control]="form.controls.line1"><input formControlName="line1" autocomplete="address-line1" placeholder="House number and street" /></app-field>
        <app-field class="half" label="Area" [optional]="true" [control]="form.controls.line2"><input formControlName="line2" autocomplete="address-line2" /></app-field>
        <app-field class="half" label="Landmark" [optional]="true" [control]="form.controls.landmark"><input formControlName="landmark" /></app-field>
        <app-field class="half" label="City" [control]="form.controls.city"><input formControlName="city" autocomplete="address-level2" /></app-field>
        <app-field class="half" label="Postal code" [control]="form.controls.postalCode"><input formControlName="postalCode" autocomplete="postal-code" /></app-field>
        <app-field class="half" label="State" [control]="form.controls.state">
          <select *ngIf="form.value.country === 'IN'; else free" formControlName="state" autocomplete="address-level1"><option value="">Choose</option><option *ngFor="let s of states">{{ s }}</option></select>
          <ng-template #free><input formControlName="state" autocomplete="address-level1" /></ng-template></app-field>
        <app-field class="half" label="Country" [control]="form.controls.country"><select formControlName="country" autocomplete="country"><option *ngFor="let c of countries" [value]="c.value">{{ c.label }}</option></select></app-field>
        <app-field label="Delivery instructions" [optional]="true" [control]="form.controls.deliveryInstructions"><input formControlName="deliveryInstructions" /></app-field>
        <app-field class="half" label="Address type"><select formControlName="label"><option value="home">Home</option><option value="work">Work</option><option value="other">Other</option></select></app-field>
        <label class="check"><input type="checkbox" formControlName="isDefault" /> Use as my default address</label>
      </div>
      <p class="form-error" *ngIf="error" role="alert">{{ error }}</p>
      <div class="actions"><button class="btn primary" [disabled]="busy">{{ busy ? 'Saving' : 'Save address' }}</button>
        <button type="button" class="btn" *ngIf="cancellable" (click)="cancelled.emit()">Cancel</button></div>
    </form>`,
})
export class AddressFormComponent implements OnInit {
  @Input() address?: Address;
  @Input() cancellable = true;
  @Output() saved = new EventEmitter<Address>();
  @Output() cancelled = new EventEmitter<void>();
  readonly states = INDIAN_STATES;
  readonly countries = COUNTRIES;
  busy = false;
  error = '';
  form = this.fb.nonNullable.group({
    recipientName: ['', Validators.required], phone: ['', Validators.required], line1: ['', Validators.required], line2: [''], landmark: [''],
    city: ['', Validators.required], state: ['', Validators.required], postalCode: ['', Validators.required], country: [environment.country],
    deliveryInstructions: [''], label: ['home'], isDefault: [false],
  });
  constructor(private fb: FormBuilder, private api: ApiService) {}

  ngOnInit(): void { if (this.address) this.form.patchValue(this.address); }
  save(): void {
    this.form.markAllAsTouched();
    Object.values(this.form.controls).forEach((c) => c.updateValueAndValidity());
    if (this.form.invalid) return;
    this.busy = true;
    this.error = '';
    const body = this.form.getRawValue();
    (this.address ? this.api.patch<Address>(`/addresses/${this.address._id}`, body) : this.api.post<Address>('/users/me/addresses', body)).subscribe({
      next: (a) => { this.busy = false; this.saved.emit(a); },
      error: (err) => { this.busy = false; this.error = applyErrors(this.form, err); },
    });
  }
}

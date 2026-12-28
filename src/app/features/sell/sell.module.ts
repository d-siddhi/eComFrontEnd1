import { Component, NgModule, OnInit } from '@angular/core';
import { UntypedFormGroup } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ApiService, applyErrors, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Shop } from '../../core/models';
import { buildForm, Field, readForm } from '../../shared/fields';
import { SharedModule } from '../../shared/shared.module';

/** Apply to become a seller, and follow the decision. */
@Component({
  template: `
    <h1>Sell with us</h1>
    <p *ngIf="staff">Staff accounts cannot also sell. Register a separate account with another email address to open a shop.</p>
    <ng-container *ngIf="loaded; else wait">
      <ng-container *ngIf="shop as s">
        <div class="section-head"><h2>{{ s.shopName }}</h2><app-status [value]="s.status"></app-status></div>
        <p *ngIf="s.status === 'pending'">We are checking your application. You will get a notification and an email when it is decided.</p>
        <ng-container *ngIf="s.status === 'approved'"><p>Your shop is approved.</p><a class="btn primary" routerLink="/seller">Open my shop</a></ng-container>
        <p *ngIf="s.status === 'suspended'">Your shop is suspended and its products are not on sale. <a routerLink="/support/new">Contact support</a></p>
        <p *ngIf="s.status === 'rejected'">Your application was not approved. Correct the details below and send it again.</p>
        <p class="notice" *ngIf="s.decisionNote">Message from the store: {{ s.decisionNote }}</p></ng-container>
      <form class="narrow" *ngIf="form" (ngSubmit)="send()" novalidate><p *ngIf="!shop">Tell us about your shop. Once we approve it, you can list products, manage your stock and see your orders.</p>
        <app-fields [fields]="fields" [form]="form"></app-fields><p class="form-error" *ngIf="problem" role="alert">{{ problem }}</p><button class="btn primary large" [disabled]="busy">{{ busy ? 'Sending' : 'Send application' }}</button></form></ng-container>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template>`,
})
export class SellComponent implements OnInit {
  readonly fields: Field[] = [
    { key: 'shopName', label: 'Shop name', required: true, hint: 'Customers see this on your products' }, { key: 'description', label: 'What you sell', type: 'textarea' },
    { key: 'phone', label: 'Phone', required: true, half: true }, { key: 'city', label: 'City', required: true, half: true }, { key: 'taxNumber', label: 'Tax number', hint: 'For example your GSTIN, if you have one' },
  ];
  /** The store approves sellers, so its own staff apply with a separate account. */
  readonly staff = this.auth.can('admin.access');
  shop?: Shop | null;
  form?: UntypedFormGroup;
  loaded = false;
  busy = false;
  problem = '';
  error = '';
  constructor(private api: ApiService, private auth: AuthService) {}
  ngOnInit(): void { this.load(); }
  load(): void { this.error = ''; this.api.get<Shop | null>('/seller/shop').subscribe({ next: (s) => this.show(s), error: (e) => (this.error = errorMessage(e)) }); }
  send(): void {
    const form = this.form!;
    form.markAllAsTouched();
    Object.values(form.controls).forEach((c) => c.updateValueAndValidity());
    if (form.invalid) { this.problem = 'Please check the highlighted fields.'; return; }
    this.busy = true;
    this.problem = '';
    this.api.post<Shop>('/seller/shop', readForm(this.fields, form, undefined)).subscribe({ next: (s) => { this.busy = false; this.show(s); }, error: (e) => { this.busy = false; this.problem = applyErrors(form, e); } });
  }
  private show(s: Shop | null): void {
    this.shop = s;
    this.loaded = true;
    this.form = !this.staff && (!s || s.status === 'rejected') ? buildForm(this.fields, s) : undefined;
    // Approved or suspended since sign-in: fetch the new permissions, so the menus match.
    if (s && (s.status === 'approved') !== this.auth.can('products.own')) this.auth.reload().subscribe({ error: () => undefined });
  }
}

@NgModule({ declarations: [SellComponent], imports: [SharedModule, RouterModule.forChild([{ path: '', component: SellComponent }])] })
export class SellModule {}

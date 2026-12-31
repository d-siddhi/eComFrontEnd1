import { Component, NgModule, OnInit } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ApiService, applyErrors, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ROLES } from '../../core/constants';
import { FeedbackService } from '../../core/feedback.service';
import { Address, Page, Product } from '../../core/models';
import { SharedModule } from '../../shared/shared.module';

interface Dashboard { recentOrders: { _id: string; orderNumber: string; status: string; currency: string; createdAt: string; totals: { grandTotal: number } }[]; savedItemCount: number; recentlyViewed: Product[]; unreadNotifications: number; }

@Component({
  template: `
    <h1>Hello, {{ auth.user?.firstName }}</h1>
    <p class="muted">Your access: {{ roles }}</p>
    <p class="notice" *ngIf="auth.user && !auth.user.isEmailVerified">Your email address is not confirmed yet. <button type="button" class="link" (click)="resend()" [disabled]="sent">{{ sent ? 'Link sent' : 'Send the link again' }}</button></p>
    <ng-container *ngIf="data as d; else wait">
      <div class="quick"><a routerLink="/wishlist"><b>{{ d.savedItemCount }}</b> saved {{ d.savedItemCount === 1 ? 'item' : 'items' }}</a><a routerLink="/profile/notifications"><b>{{ d.unreadNotifications }}</b> unread {{ d.unreadNotifications === 1 ? 'notification' : 'notifications' }}</a></div>
      <div class="section-head"><h2>Recent orders</h2><a class="btn small" routerLink="/orders" *ngIf="d.recentOrders.length">See all</a></div>
      <ul class="records" *ngIf="d.recentOrders.length; else none"><li *ngFor="let o of d.recentOrders"><a [routerLink]="['/orders', o._id]"><span class="grow"><strong>{{ o.orderNumber }}</strong><span class="muted">{{ o.createdAt | date: 'd MMM y' }}</span></span><app-status [value]="o.status"></app-status><b>{{ o.totals.grandTotal | money: o.currency }}</b></a></li></ul>
      <ng-template #none><p>You have not ordered anything yet. <a routerLink="/products">Browse products</a></p></ng-template>
      <ng-container *ngIf="d.recentlyViewed.length"><h2>Recently viewed</h2><div class="product-grid"><app-product-card *ngFor="let p of d.recentlyViewed.slice(0, 4)" [product]="p"></app-product-card></div></ng-container>
    </ng-container>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template>`,
})
export class OverviewComponent implements OnInit {
  data?: Dashboard;
  get roles(): string { return (this.auth.user?.roles ?? []).map((r) => ROLES[r]).join(', '); }
  sent = false;
  error = '';
  constructor(public auth: AuthService, private api: ApiService, private feedback: FeedbackService) {}
  ngOnInit(): void { this.load(); }
  load(): void { this.error = ''; this.api.get<Dashboard>('/users/me/dashboard').subscribe({ next: (d) => (this.data = d), error: (e) => (this.error = errorMessage(e)) }); }
  resend(): void { this.sent = true; this.api.post('/auth/resend-verification').subscribe({ next: () => this.feedback.ok('We have emailed you a new link'), error: (e) => { this.sent = false; this.feedback.error(e); } }); }
}

@Component({
  template: `
    <div class="section-head"><h1>Addresses</h1><button type="button" class="btn primary" (click)="editing = null">Add address</button></div>
    <ng-container *ngIf="addresses; else wait"><div class="address-grid" *ngIf="addresses.length; else none"><article *ngFor="let a of addresses"><p><strong>{{ a.recipientName }}</strong> <em>{{ a.label | label }}</em> <app-status *ngIf="a.isDefault" value="default"></app-status></p>
      <address>{{ a.line1 }}<br /><ng-container *ngIf="a.line2">{{ a.line2 }}<br /></ng-container>{{ a.city }}, {{ a.state }} {{ a.postalCode }}<br />{{ a.phone }}</address><div class="actions"><button type="button" class="link" (click)="editing = a">Edit</button><button type="button" class="link" *ngIf="!a.isDefault" (click)="makeDefault(a)">Make default</button><button type="button" class="link" (click)="remove(a)">Remove</button></div></article></div></ng-container>
    <app-dialog *ngIf="editing !== undefined" [drawer]="true" [title]="editing ? 'Edit address' : 'Add address'" (closed)="editing = undefined"><div class="dialog-body"><app-address-form [address]="editing || undefined" (saved)="editing = undefined; load()" (cancelled)="editing = undefined"></app-address-form></div></app-dialog>
    <ng-template #none><app-empty icon="pin" title="No saved addresses" text="Save an address to check out faster."></app-empty></ng-template>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template>`,
})
export class AddressesComponent implements OnInit {
  addresses?: Address[];
  editing?: Address | null;
  error = '';
  constructor(private api: ApiService, private feedback: FeedbackService) {}
  ngOnInit(): void { this.load(); }
  load(): void { this.error = ''; this.api.get<Address[]>('/users/me/addresses').subscribe({ next: (a) => (this.addresses = a), error: (e) => (this.error = errorMessage(e)) }); }
  makeDefault(a: Address): void { this.api.patch(`/addresses/${a._id}`, { isDefault: true }).subscribe({ next: () => this.load(), error: (e) => this.feedback.error(e) }); }
  remove(a: Address): void { this.feedback.ask({ title: 'Remove this address?', text: `${a.recipientName}, ${a.line1}`, confirm: 'Remove address', danger: true }).subscribe(() => this.api.delete(`/addresses/${a._id}`).subscribe({ next: () => this.load(), error: (e) => this.feedback.error(e) })); }
}

interface Notice { _id: string; title: string; message?: string; resourceType?: string; resourceId?: string; readAt: string | null; createdAt: string; }
@Component({
  template: `
    <div class="section-head"><h1>Notifications</h1><button type="button" class="btn" *ngIf="unread" (click)="markRead()">Mark all as read</button></div>
    <ng-container *ngIf="page && !error; else wait"><ul class="records" *ngIf="page.data.length; else none"><li *ngFor="let n of page.data" [class.unread]="!n.readAt"><a [routerLink]="link(n)"><span class="grow"><strong>{{ n.title }}</strong><span *ngIf="n.message">{{ n.message }}</span></span><span class="muted">{{ n.createdAt | date: 'd MMM, h:mm a' }}</span></a></li></ul><app-pager [info]="page.pagination" (go)="load($event)"></app-pager></ng-container>
    <ng-template #none><app-empty icon="bell" title="No notifications" text="Updates about your orders, returns and questions will appear here."></app-empty></ng-template>
    <ng-template #wait><app-loader [error]="error" (retry)="load(1)"></app-loader></ng-template>`,
})
export class NotificationsComponent implements OnInit {
  page?: Page<Notice>;
  error = '';
  constructor(private api: ApiService, private feedback: FeedbackService) {}
  ngOnInit(): void { this.load(1); }
  get unread(): boolean { return !!this.page?.data.some((n) => !n.readAt); }
  load(page: number): void { this.error = ''; this.api.list<Notice>('/notifications', { page }).subscribe({ next: (p) => (this.page = p), error: (e) => (this.error = errorMessage(e)) }); }
  markRead(): void { this.api.post('/notifications/read').subscribe({ next: () => this.load(this.page!.pagination.page), error: (e) => this.feedback.error(e) }); }
  link(n: Notice): string[] { const base: Record<string, string> = { order: '/orders', return: '/returns', ticket: '/support', product: '/products' }; const areas: Record<string, string> = { sale: '/seller/orders', seller: '/sell', delivery: '/deliveries' }; const area = areas[n.resourceType ?? '']; if (area) return [area]; const to = base[n.resourceType ?? '']; return to && n.resourceId ? [to, n.resourceId] : ['/profile/notifications']; }
}

@Component({
  template: `
    <h1>Details and password</h1>
    <form class="narrow" [formGroup]="profile" (ngSubmit)="saveProfile()" novalidate><h2>Your details</h2><div class="fields">
      <app-field class="half" label="First name" [control]="profile.controls.firstName"><input formControlName="firstName" autocomplete="given-name" /></app-field><app-field class="half" label="Last name" [optional]="true" [control]="profile.controls.lastName"><input formControlName="lastName" autocomplete="family-name" /></app-field>
      <app-field label="Phone" [optional]="true" [control]="profile.controls.phone"><input type="tel" formControlName="phone" autocomplete="tel" /></app-field><label class="check"><input type="checkbox" formControlName="marketingOptIn" /> Email me about offers</label></div>
      <p class="muted">Your email address is {{ auth.user?.email }}</p><p class="form-error" *ngIf="profileError" role="alert">{{ profileError }}</p><button class="btn primary">Save details</button></form>
    <form class="narrow" [formGroup]="password" (ngSubmit)="savePassword()" novalidate><h2>Password</h2>
      <app-field label="Current password" [control]="password.controls.currentPassword"><app-secret><input type="password" formControlName="currentPassword" autocomplete="current-password" /></app-secret></app-field>
      <app-field label="New password" hint="At least 8 characters, with a letter and a number" [control]="password.controls.newPassword"><app-secret><input type="password" formControlName="newPassword" autocomplete="new-password" /></app-secret></app-field>
      <p class="form-error" *ngIf="passwordError" role="alert">{{ passwordError }}</p><button class="btn primary">Change password</button><p class="muted">Changing it signs you out everywhere else.</p></form>
    <section class="narrow"><h2>Sign out</h2><div class="actions"><button type="button" class="btn" (click)="signOut(false)">Sign out</button><button type="button" class="btn" (click)="signOut(true)">Sign out on all devices</button></div></section>`,
})
export class SettingsComponent implements OnInit {
  profile = this.fb.nonNullable.group({ firstName: ['', Validators.required], lastName: [''], phone: [''], marketingOptIn: [false] });
  password = this.fb.nonNullable.group({ currentPassword: ['', Validators.required], newPassword: ['', [Validators.required, Validators.minLength(8)]] });
  profileError = '';
  passwordError = '';
  constructor(public auth: AuthService, private api: ApiService, private fb: FormBuilder, private feedback: FeedbackService, private router: Router) {}
  ngOnInit(): void { this.api.get<any>('/users/me').subscribe({ next: (u) => this.profile.patchValue(u), error: (e) => (this.profileError = errorMessage(e)) }); }
  saveProfile(): void {
    this.profile.markAllAsTouched();
    Object.values(this.profile.controls).forEach((c) => c.updateValueAndValidity());
    if (this.profile.invalid) return;
    this.profileError = '';
    const { phone, ...rest } = this.profile.getRawValue();
    this.api.patch<any>('/users/me', { ...rest, ...(phone && { phone }) }).subscribe({ next: (u) => { this.auth.update({ firstName: u.firstName, lastName: u.lastName, phone: u.phone }); this.profile.patchValue(u); this.feedback.ok('Details saved'); }, error: (e) => (this.profileError = applyErrors(this.profile, e)) });
  }
  savePassword(): void {
    this.password.markAllAsTouched();
    Object.values(this.password.controls).forEach((c) => c.updateValueAndValidity());
    if (this.password.invalid) return;
    this.passwordError = '';
    this.api.post('/auth/change-password', this.password.getRawValue()).subscribe({ next: () => { this.password.reset(); this.feedback.ok('Password changed'); }, error: (e) => (this.passwordError = applyErrors(this.password, e)) });
  }
  signOut(everywhere: boolean): void { this.auth.logout(everywhere).subscribe({ next: () => { this.router.navigateByUrl('/'); this.feedback.ok('You are signed out'); }, error: (e) => this.feedback.error(e) }); }
}

@NgModule({
  declarations: [OverviewComponent, AddressesComponent, NotificationsComponent, SettingsComponent],
  imports: [SharedModule, RouterModule.forChild([{ path: '', component: OverviewComponent, title: 'Your account' }, { path: 'addresses', component: AddressesComponent, title: 'Addresses' }, { path: 'notifications', component: NotificationsComponent, title: 'Notifications' }, { path: 'settings', component: SettingsComponent, title: 'Details and password' }])],
})
export class AccountModule {}

import { Component, NgModule, OnInit } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ApiService, applyErrors, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { FeedbackService } from '../../core/feedback.service';
import { VisitorGuard } from '../../core/guards';
import { SharedModule } from '../../shared/shared.module';

const PASSWORD_HINT = 'At least 8 characters, with a letter and a number';
const passwordRules = [Validators.required, Validators.minLength(8)];

/** The two-column frame every sign-in page shares. */
@Component({
  selector: 'app-auth-frame',
  template: `<div class="auth"><div class="auth-side"><h2>One account for all your shopping</h2><ul><li *ngFor="let p of points"><app-icon name="check" [size]="18"></app-icon>{{ p }}</li></ul><app-photo seed="bag orange"></app-photo></div><div class="auth-form"><h1>{{ heading }}</h1><ng-content></ng-content></div></div>`,
  inputs: ['heading'],
})
export class AuthFrameComponent {
  heading = '';
  readonly points = ['Track, cancel and return orders', 'Save products to your wishlist', 'Check out faster with saved addresses'];
}

@Component({
  template: `
    <app-auth-frame heading="Sign in">
      <p class="notice" *ngIf="ended">Your session has ended. Sign in again to continue.</p>
      <p class="notice" *ngIf="buying">Sign in or create an account to buy. We will put your choice in your cart.</p>
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <app-field label="Email" [control]="form.controls.email"><input type="email" formControlName="email" autocomplete="email" /></app-field>
        <app-field label="Password" [control]="form.controls.password"><app-secret><input type="password" formControlName="password" autocomplete="current-password" /></app-secret></app-field>
        <p class="form-error" *ngIf="error" role="alert">{{ error }}</p>
        <button class="btn primary large" [disabled]="busy">{{ busy ? 'Signing in' : 'Sign in' }}</button>
      </form>
      <p><a routerLink="/auth/forgot-password">Forgot your password?</a></p>
      <p>New here? <a routerLink="/auth/register" queryParamsHandling="preserve">Create an account</a></p>
    </app-auth-frame>`,
})
export class LoginComponent {
  readonly ended = this.route.snapshot.queryParamMap.has('ended');
  readonly buying = this.route.snapshot.queryParamMap.has('buying');
  form = this.fb.nonNullable.group({ email: ['', [Validators.required, Validators.email]], password: ['', Validators.required] });
  busy = false;
  error = '';
  constructor(private fb: FormBuilder, private auth: AuthService, private route: ActivatedRoute, private router: Router) {}
  submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.busy = true;
    this.error = '';
    const { email, password } = this.form.getRawValue();
    this.auth.login(email.trim(), password).subscribe({
      next: () => this.router.navigateByUrl(this.route.snapshot.queryParamMap.get('returnUrl') || this.auth.home),
      error: (e) => { this.busy = false; this.error = errorMessage(e); },
    });
  }
}

@Component({
  template: `
    <app-auth-frame heading="Create your account">
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <div class="fields">
          <app-field class="half" label="First name" [control]="form.controls.firstName"><input formControlName="firstName" autocomplete="given-name" /></app-field>
          <app-field class="half" label="Last name" [optional]="true" [control]="form.controls.lastName"><input formControlName="lastName" autocomplete="family-name" /></app-field>
          <app-field label="Email" [control]="form.controls.email"><input type="email" formControlName="email" autocomplete="email" /></app-field>
          <app-field label="Phone" [optional]="true" [control]="form.controls.phone"><input type="tel" formControlName="phone" autocomplete="tel" /></app-field>
          <app-field label="Password" [hint]="hint" [control]="form.controls.password"><app-secret><input type="password" formControlName="password" autocomplete="new-password" /></app-secret></app-field>
          <label class="check"><input type="checkbox" formControlName="marketingOptIn" /> Email me about offers</label>
        </div>
        <p class="form-error" *ngIf="error" role="alert">{{ error }}</p>
        <button class="btn primary large" [disabled]="busy">{{ busy ? 'Creating account' : 'Create account' }}</button>
      </form>
      <p>Already registered? <a routerLink="/auth/login" queryParamsHandling="preserve">Sign in</a></p>
    </app-auth-frame>`,
})
export class RegisterComponent {
  readonly hint = PASSWORD_HINT;
  form = this.fb.nonNullable.group({ firstName: ['', Validators.required], lastName: [''], email: ['', [Validators.required, Validators.email]], phone: [''], password: ['', passwordRules], marketingOptIn: [false] });
  busy = false;
  error = '';
  constructor(private fb: FormBuilder, private auth: AuthService, private route: ActivatedRoute, private router: Router, private feedback: FeedbackService) {}
  submit(): void {
    this.form.markAllAsTouched();
    Object.values(this.form.controls).forEach((c) => c.updateValueAndValidity());
    if (this.form.invalid) return;
    this.busy = true;
    this.error = '';
    const { phone, ...rest } = this.form.getRawValue();
    this.auth.register({ ...rest, ...(phone && { phone }) }).subscribe({
      next: () => {
        this.feedback.ok('Account created. We have emailed you a link to confirm your address.');
        this.router.navigateByUrl(this.route.snapshot.queryParamMap.get('returnUrl') || '/');
      },
      error: (e) => { this.busy = false; this.error = applyErrors(this.form, e); },
    });
  }
}

@Component({
  template: `
    <app-auth-frame heading="Reset your password">
      <p *ngIf="sent; else ask">If an account exists for {{ email.value }}, a reset link is on its way. The link works for 30 minutes.</p>
      <ng-template #ask><p>Enter your email and we will send you a link to choose a new password.</p>
        <form (ngSubmit)="submit()" novalidate><app-field label="Email" [control]="email"><input type="email" [formControl]="email" autocomplete="email" /></app-field>
          <p class="form-error" *ngIf="error" role="alert">{{ error }}</p><button class="btn primary large" [disabled]="busy">Send reset link</button></form></ng-template>
      <p><a class="btn" routerLink="/auth/login">Back to sign in</a></p>
    </app-auth-frame>`,
})
export class ForgotPasswordComponent {
  email = this.fb.nonNullable.control('', [Validators.required, Validators.email]);
  sent = false;
  busy = false;
  error = '';
  constructor(private fb: FormBuilder, private api: ApiService) {}
  submit(): void {
    this.email.markAsTouched();
    if (this.email.invalid) return;
    this.busy = true;
    this.api.post('/auth/forgot-password', { email: this.email.value.trim() }).subscribe({ next: () => (this.sent = true), error: (e) => { this.busy = false; this.error = errorMessage(e); } });
  }
}

@Component({
  template: `
    <app-auth-frame heading="Choose a new password">
      <form *ngIf="token; else broken" (ngSubmit)="submit()" novalidate>
        <app-field label="New password" [hint]="hint" [control]="password"><app-secret><input type="password" [formControl]="password" autocomplete="new-password" /></app-secret></app-field>
        <p class="form-error" *ngIf="error" role="alert">{{ error }}</p><button class="btn primary large" [disabled]="busy">Save new password</button></form>
      <ng-template #broken><p>This link is incomplete. Open the link in your email again, or request a new one.</p></ng-template>
      <p><a routerLink="/auth/forgot-password">Request a new link</a></p>
    </app-auth-frame>`,
})
export class ResetPasswordComponent {
  readonly hint = PASSWORD_HINT;
  readonly token = this.route.snapshot.queryParamMap.get('token');
  password = this.fb.nonNullable.control('', passwordRules);
  busy = false;
  error = '';
  constructor(private fb: FormBuilder, private api: ApiService, private route: ActivatedRoute, private router: Router, private auth: AuthService, private feedback: FeedbackService) {}
  submit(): void {
    this.password.markAsTouched();
    if (this.password.invalid) return;
    this.busy = true;
    this.api.post('/auth/reset-password', { token: this.token, password: this.password.value }).subscribe({
      // The server has ended every session, including one open in this browser.
      next: () => { this.auth.clear(); this.feedback.ok('Password changed. Sign in with your new password.'); this.router.navigateByUrl('/auth/login'); },
      error: (e) => { this.busy = false; this.error = errorMessage(e); },
    });
  }
}

@Component({
  template: `
    <app-auth-frame heading="Confirm your email">
      <p *ngIf="state === 'wait'" role="status">Checking your link</p>
      <ng-container *ngIf="state === 'ok'"><p>Your email address is confirmed.</p><a class="btn primary" routerLink="/">Start shopping</a></ng-container>
      <ng-container *ngIf="state === 'failed'"><p role="alert">{{ error }}</p><p>You can request a new link from <a routerLink="/profile">your account</a>.</p></ng-container>
    </app-auth-frame>`,
})
export class VerifyEmailComponent implements OnInit {
  state: 'wait' | 'ok' | 'failed' = 'wait';
  error = '';
  constructor(private api: ApiService, private route: ActivatedRoute, private auth: AuthService) {}
  ngOnInit(): void {
    this.api.post('/auth/verify-email', { token: this.route.snapshot.queryParamMap.get('token') ?? '' }).subscribe({
      next: () => { this.state = 'ok'; this.auth.update({ isEmailVerified: true }); },
      error: (e) => { this.state = 'failed'; this.error = e.status === 400 ? 'This link is invalid or has expired.' : errorMessage(e); },
    });
  }
}

@NgModule({
  declarations: [AuthFrameComponent, LoginComponent, RegisterComponent, ForgotPasswordComponent, ResetPasswordComponent, VerifyEmailComponent],
  imports: [SharedModule, RouterModule.forChild([
    { path: '', pathMatch: 'full', redirectTo: 'login' },
    { path: 'login', component: LoginComponent, title: 'Sign in', canActivate: [VisitorGuard] },
    { path: 'register', component: RegisterComponent, title: 'Create account', canActivate: [VisitorGuard] },
    { path: 'forgot-password', component: ForgotPasswordComponent, title: 'Reset password' },
    { path: 'reset-password', component: ResetPasswordComponent, title: 'Choose a new password' },
    { path: 'verify-email', component: VerifyEmailComponent, title: 'Confirm email' },
  ])],
})
export class AuthModule {}

import { Component, NgModule, OnInit } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ApiService, applyErrors, errorMessage } from '../../core/api.service';
import { TICKET_CATEGORIES, toOptions } from '../../core/constants';
import { FeedbackService } from '../../core/feedback.service';
import { Page, Ticket } from '../../core/models';
import { SharedModule } from '../../shared/shared.module';

@Component({
  template: `
    <div class="section-head"><h1>Support</h1><a class="btn primary" routerLink="/support/new">Ask a question</a></div>
    <ng-container *ngIf="page && !error; else wait">
      <ul class="records" *ngIf="page.data.length; else none"><li *ngFor="let t of page.data"><a [routerLink]="['/support', t._id]"><span class="grow"><strong>{{ t.subject }}</strong><span class="muted">{{ t.ticketNumber }}, updated {{ t.updatedAt | date: 'd MMM y, h:mm a' }}</span></span><app-status [value]="t.status"></app-status></a></li></ul>
      <app-pager [info]="page.pagination" (go)="load($event)"></app-pager></ng-container>
    <ng-template #none><app-empty icon="chat" title="No questions yet" text="Ask about an order, a payment or anything else. Replies appear here and in your email."></app-empty></ng-template>
    <ng-template #wait><app-loader [error]="error" (retry)="load(1)"></app-loader></ng-template>`,
})
export class TicketsComponent implements OnInit {
  page?: Page<Ticket>;
  error = '';
  constructor(private api: ApiService) {}
  ngOnInit(): void { this.load(1); }
  load(page: number): void { this.error = ''; this.api.list<Ticket>('/support/tickets', { page }).subscribe({ next: (p) => (this.page = p), error: (e) => (this.error = errorMessage(e)) }); }
}

@Component({
  template: `
    <h1>Ask a question</h1><p *ngIf="orderNumber">About order {{ orderNumber }}</p>
    <form class="narrow" [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <app-field label="Topic"><select formControlName="category"><option *ngFor="let c of categories" [value]="c.value">{{ c.label }}</option></select></app-field>
      <app-field label="Subject" [control]="form.controls.subject"><input formControlName="subject" maxlength="200" /></app-field>
      <app-field label="Your question" [control]="form.controls.message"><textarea rows="6" formControlName="message" maxlength="5000"></textarea></app-field>
      <div class="field"><span class="field-label">Images <em>optional</em></span><app-image-input formControlName="attachments" [multiple]="true"></app-image-input></div>
      <p class="form-error" *ngIf="error" role="alert">{{ error }}</p><button class="btn primary large" [disabled]="busy">{{ busy ? 'Sending' : 'Send question' }}</button></form>`,
})
export class NewTicketComponent {
  readonly categories = toOptions(TICKET_CATEGORIES);
  readonly orderNumber = this.route.snapshot.queryParamMap.get('number');
  private readonly order = this.route.snapshot.queryParamMap.get('order');
  form = this.fb.nonNullable.group({ category: [this.order ? 'order' : 'other'], subject: ['', Validators.required], message: ['', Validators.required], attachments: [[] as string[]] });
  busy = false;
  error = '';
  constructor(private api: ApiService, private fb: FormBuilder, private route: ActivatedRoute, private router: Router, private feedback: FeedbackService) {}
  submit(): void {
    this.form.markAllAsTouched();
    Object.values(this.form.controls).forEach((c) => c.updateValueAndValidity());
    if (this.form.invalid) return;
    this.busy = true;
    this.api.post<Ticket>('/support/tickets', { ...this.form.getRawValue(), ...(this.order && { order: this.order }) }).subscribe({
      next: (t) => { this.feedback.ok('Your question is sent'); this.router.navigate(['/support', t._id], { replaceUrl: true }); },
      error: (e) => { this.busy = false; this.error = applyErrors(this.form, e); },
    });
  }
}

@Component({
  template: `
    <ng-container *ngIf="ticket as t; else wait"><div class="section-head"><div><h1>{{ t.subject }}</h1><p class="muted">{{ t.ticketNumber }}<ng-container *ngIf="t.order">. <a class="btn small" [routerLink]="['/orders', t.order]">View order</a></ng-container></p></div><app-status [value]="t.status"></app-status></div>
      <ol class="thread"><li *ngFor="let m of t.messages" [class.ours]="m.senderType === 'customer'"><p class="prose">{{ m.body }}</p><div class="photo-row" *ngIf="m.attachments.length"><app-zoom-photo *ngFor="let i of m.attachments; let n = index" [url]="i" name="Attached image" [images]="m.attachments" [index]="n"></app-zoom-photo></div><small class="muted">{{ m.senderType === 'customer' ? 'You' : 'Store support' }}, {{ m.sentAt | date: 'd MMM, h:mm a' }}</small></li></ol>
      <form class="narrow" *ngIf="t.status !== 'closed'; else closed" (ngSubmit)="reply()"><app-field label="Reply"><textarea rows="4" name="text" maxlength="5000" [(ngModel)]="text"></textarea></app-field><button class="btn primary" [disabled]="busy || !text.trim()">Send reply</button></form>
      <ng-template #closed><p>This conversation is closed. <a class="btn small" routerLink="/support/new">Ask a new question</a></p></ng-template></ng-container>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template>`,
})
export class TicketComponent implements OnInit {
  ticket?: Ticket;
  text = '';
  busy = false;
  error = '';
  private readonly id = this.route.snapshot.paramMap.get('id');
  constructor(private api: ApiService, private route: ActivatedRoute, private feedback: FeedbackService) {}
  ngOnInit(): void { this.load(); }
  load(): void { this.error = ''; this.api.get<Ticket>(`/support/tickets/${this.id}`).subscribe({ next: (t) => (this.ticket = t), error: (e) => (this.error = errorMessage(e)) }); }
  reply(): void {
    this.busy = true;
    this.api.post<Ticket>(`/support/tickets/${this.id}/messages`, { message: this.text.trim() }).subscribe({ next: (t) => { this.ticket = t; this.text = ''; this.busy = false; }, error: (e) => { this.busy = false; this.feedback.error(e); } });
  }
}

@NgModule({
  declarations: [TicketsComponent, NewTicketComponent, TicketComponent],
  imports: [SharedModule, RouterModule.forChild([{ path: '', component: TicketsComponent }, { path: 'new', component: NewTicketComponent }, { path: ':id', component: TicketComponent }])],
})
export class SupportModule {}

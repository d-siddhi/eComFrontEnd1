import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api.service';
import { humanize, TICKET_NEXT } from '../../core/constants';
import { FeedbackService } from '../../core/feedback.service';
import { Ticket } from '../../core/models';
import { FormPanel } from '../../shared/dialogs';
import { ResourcesService } from './resources.service';

@Component({
  template: `
    <ng-container *ngIf="ticket as t; else wait"><nav class="crumbs"><app-icon name="left" [size]="14"></app-icon><a routerLink="/admin/tickets">Support tickets</a></nav>
      <div class="section-head"><div><h1>{{ t.subject }}</h1><p class="muted">{{ t.ticketNumber }}, {{ t.category | label }}, {{ t.priority | label }} priority. <a class="btn small" *ngIf="t.order" [routerLink]="['/admin/orders', t.order]">View order</a></p></div><app-status [value]="t.status"></app-status></div>
      <div class="actions"><button type="button" class="btn" *ngIf="t.status !== 'closed'" (click)="panel = resources.assignPanel(t)">Assign or set priority</button><button type="button" class="btn" *ngFor="let s of next" [disabled]="busy" (click)="move(s)">Mark as {{ name(s).toLowerCase() }}</button></div>
      <ol class="thread"><li *ngFor="let m of t.messages" [class.ours]="m.senderType === 'staff'" [class.internal]="m.isInternal"><p class="prose">{{ m.body }}</p><div class="photo-row" *ngIf="m.attachments.length"><app-zoom-photo *ngFor="let i of m.attachments; let n = index" [url]="i" name="Attached image" [images]="m.attachments" [index]="n"></app-zoom-photo></div><small class="muted">{{ m.isInternal ? 'Internal note' : m.senderType === 'staff' ? 'Support' : 'Customer' }}, {{ m.sentAt | date: 'd MMM, h:mm a' }}</small></li></ol>
      <form class="narrow" *ngIf="t.status !== 'closed'" (ngSubmit)="reply()"><app-field [label]="internal ? 'Internal note' : 'Reply to the customer'"><textarea rows="4" name="text" [(ngModel)]="text"></textarea></app-field><label class="check"><input type="checkbox" name="internal" [(ngModel)]="internal" /> Internal note, hidden from the customer</label><button class="btn primary" [disabled]="busy || !text.trim()">{{ internal ? 'Save note' : 'Send reply' }}</button></form></ng-container>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template><app-form-panel *ngIf="panel" [panel]="panel" (closed)="panel = undefined" (saved)="panel = undefined; load()"></app-form-panel>`,
})
export class TicketAdminComponent implements OnInit {
  readonly name = humanize;
  ticket?: Ticket;
  text = '';
  internal = false;
  panel?: FormPanel;
  busy = false;
  error = '';
  private readonly id = this.route.snapshot.paramMap.get('id');
  constructor(public resources: ResourcesService, private api: ApiService, private route: ActivatedRoute, private feedback: FeedbackService) {}
  ngOnInit(): void { this.load(); }
  get next(): string[] { return TICKET_NEXT[this.ticket!.status] ?? []; }
  load(): void { this.error = ''; this.api.get<Ticket>(`/support/tickets/${this.id}`).subscribe({ next: (t) => { this.ticket = t; this.busy = false; }, error: (e) => (this.error = errorMessage(e)) }); }
  move(status: string): void { this.busy = true; this.api.patch(`/support/tickets/${this.id}`, { status }).subscribe({ next: () => { this.feedback.ok('Ticket updated'); this.load(); }, error: (e) => { this.busy = false; this.feedback.error(e); } }); }
  reply(): void { this.busy = true; this.api.post(`/support/tickets/${this.id}/messages`, { message: this.text.trim(), isInternal: this.internal }).subscribe({ next: () => { this.text = ''; this.load(); }, error: (e) => { this.busy = false; this.feedback.error(e); } }); }
}

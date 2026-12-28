import { Component, NgModule, OnInit } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api.service';
import { DELIVERY_NEXT } from '../../core/constants';
import { FeedbackService } from '../../core/feedback.service';
import { Delivery, Page } from '../../core/models';
import { SharedModule } from '../../shared/shared.module';
import { AreaLayoutComponent } from '../admin/admin-layout.component';
import { AreaModule } from '../admin/area.module';
import { Area } from '../admin/pages';

const AREA: Area = { name: 'deliveries', url: '/deliveries', pages: [{ path: '', label: 'To deliver', icon: 'truck', group: '', can: ['deliveries.own'] }, { path: 'done', label: 'Finished', icon: 'check', group: '', can: ['deliveries.own'] }] };

/** Made for a phone at the door: one card per delivery with the address, the cash to collect and the next step. */
@Component({
  template: `
    <h1>{{ done ? 'Finished' : 'To deliver' }}</h1>
    <ng-container *ngIf="page && !error; else wait">
      <ul class="deliveries" *ngIf="page.data.length; else none"><li *ngFor="let d of page.data">
        <div class="section-head"><div><h2>{{ d.orderNumber }}</h2><p class="muted">{{ d.shipmentNumber }}, {{ d.packageCount }} {{ d.packageCount === 1 ? 'package' : 'packages' }}</p></div><app-status [value]="d.status"></app-status></div>
        <ng-container *ngIf="d.address as a; else finished">
          <p class="notice" *ngIf="d.collect">Collect <strong>{{ d.collect | money: d.currency }}</strong> in cash</p>
          <address><strong>{{ a.recipientName }}</strong><br />{{ a.line1 }}<br /><ng-container *ngIf="a.line2">{{ a.line2 }}<br /></ng-container><ng-container *ngIf="a.landmark">Near {{ a.landmark }}<br /></ng-container>{{ a.city }}, {{ a.state }} {{ a.postalCode }}</address>
          <p *ngIf="a.deliveryInstructions"><strong>Instructions:</strong> {{ a.deliveryInstructions }}</p>
          <p class="muted"><ng-container *ngFor="let i of d.items; let last = last">{{ i.quantity }} × {{ i.name }}{{ last ? '' : ', ' }}</ng-container></p>
          <p *ngIf="d.status === 'failed_delivery'">Last attempt failed: {{ d.exceptionReason }}</p>
          <p *ngIf="d.status === 'created'">The store has not dispatched this yet.</p>
          <div class="actions"><button type="button" class="btn primary" *ngIf="can(d, 'out_for_delivery')" [disabled]="busy" (click)="save(d, 'out_for_delivery')">{{ d.status === 'failed_delivery' ? 'Try again' : 'Start delivery' }}</button>
            <button type="button" class="btn primary" *ngIf="can(d, 'delivered')" [disabled]="busy" (click)="delivered(d)">Delivered</button><button type="button" class="btn" *ngIf="can(d, 'failed_delivery')" [disabled]="busy" (click)="failed(d)">Could not deliver</button>
            <a class="btn" [href]="'tel:' + a.phone">Call</a><a class="btn" [href]="map(d)" target="_blank" rel="noopener">Map</a></div></ng-container>
        <ng-template #finished><p>{{ d.city }}<ng-container *ngIf="d.deliveredAt">, delivered {{ d.deliveredAt | date: "d MMMM y 'at' h:mm a" }}</ng-container></p></ng-template></li></ul>
      <app-pager [info]="page.pagination" (go)="load($event)"></app-pager></ng-container>
    <ng-template #none><app-empty icon="truck" [title]="done ? 'No finished deliveries yet' : 'Nothing to deliver right now'" [text]="done ? '' : 'Deliveries appear here when the store assigns them to you.'"></app-empty></ng-template>
    <ng-template #wait><app-loader [error]="error" (retry)="load(1)"></app-loader></ng-template>`,
})
export class DeliveriesComponent implements OnInit {
  readonly done: boolean = !!this.route.snapshot.data['done'];
  page?: Page<Delivery>;
  busy = false;
  error = '';
  constructor(private api: ApiService, private route: ActivatedRoute, private feedback: FeedbackService) {}
  ngOnInit(): void { this.load(1); }
  load(page: number): void { this.error = ''; this.api.list<Delivery>('/deliveries', { view: this.done ? 'done' : 'open', page }).subscribe({ next: (p) => { this.page = p; this.busy = false; }, error: (e) => { this.busy = false; this.error = errorMessage(e); } }); }
  can(d: Delivery, step: string): boolean { return (DELIVERY_NEXT[d.status] ?? []).includes(step); }
  map(d: Delivery): string { const a = d.address!; return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([a.line1, a.line2, a.city, a.state, a.postalCode].filter(Boolean).join(', '))}`; }
  save(d: Delivery, status: string, note?: string): void {
    this.busy = true;
    const said: Record<string, string> = { out_for_delivery: 'Delivery started', delivered: 'Marked as delivered', failed_delivery: 'Failed attempt recorded' };
    this.api.patch(`/deliveries/${d._id}/status`, { status, ...(note && { note }) }).subscribe({ next: () => { this.feedback.ok(said[status]); this.load(1); }, error: (e) => { this.feedback.error(e); this.load(1); } });
  }
  delivered(d: Delivery): void {
    this.feedback.ask({ title: 'Mark as delivered?', text: d.collect ? `Confirm that you collected ${d.collect} ${d.currency} in cash. The order is then marked as paid.` : 'This cannot be undone.', confirm: 'Delivered' }).subscribe(() => this.save(d, 'delivered'));
  }
  failed(d: Delivery): void {
    this.feedback.ask({ title: 'Could not deliver?', text: 'The customer and the store can see this.', confirm: 'Save', reasonLabel: 'What happened' }).subscribe((r) => this.save(d, 'failed_delivery', r));
  }
}

@NgModule({
  declarations: [DeliveriesComponent],
  imports: [SharedModule, AreaModule, RouterModule.forChild([{ path: '', component: AreaLayoutComponent, data: { area: AREA }, children: [{ path: '', component: DeliveriesComponent, title: 'To deliver' }, { path: 'done', component: DeliveriesComponent, title: 'Finished deliveries', data: { done: true } }, { path: '**', redirectTo: '' }] }])],
})
export class DeliveriesModule {}

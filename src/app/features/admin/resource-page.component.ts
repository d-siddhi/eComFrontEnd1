import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { BehaviorSubject, combineLatest } from 'rxjs';
import { ApiService, errorMessage } from '../../core/api.service';
import { Page } from '../../core/models';
import { FormPanel } from '../../shared/dialogs';
import { Resource, RowAction } from './resource';
import { ResourcesService } from './resources.service';

@Component({
  selector: 'app-resource-page',
  template: `
    <ng-container *ngIf="r">
      <div class="section-head"><div><h1>{{ r.title }}</h1><p class="muted" *ngIf="r.intro">{{ r.intro }}</p></div>
        <a class="btn primary" *ngIf="r.createLink" [routerLink]="r.createLink"><app-icon name="plus" [size]="16"></app-icon> Add {{ r.singular }}</a>
        <button type="button" class="btn primary" *ngIf="r.create" (click)="open()"><app-icon name="plus" [size]="16"></app-icon> Add {{ r.singular }}</button></div>
      <div class="filter-bar" *ngIf="r.filters?.length">
        <ng-container *ngFor="let f of r.filters" [ngSwitch]="f.type">
          <form *ngSwitchCase="'search'" (ngSubmit)="set(f.key, box.value)"><label>{{ f.label }}<input type="search" #box [value]="params[f.key] || ''" (search)="set(f.key, box.value)" /></label></form>
          <label *ngSwitchCase="'date'">{{ f.label }}<input type="date" [ngModel]="params[f.key] || ''" (ngModelChange)="set(f.key, $event)" /></label>
          <label *ngSwitchCase="'check'" class="check"><input type="checkbox" [checked]="params[f.key] === 'true'" (change)="set(f.key, params[f.key] ? '' : 'true')" /> {{ f.label }}</label>
          <div *ngSwitchCase="'picker'" class="picker-filter"><span>{{ f.label }}</span><app-picker [single]="true" [label]="f.label" [search]="f.search!" [resolve]="f.resolve" [ngModel]="params[f.key] || null" (ngModelChange)="set(f.key, $event)"></app-picker></div>
          <label *ngSwitchDefault>{{ f.label }}<select [ngModel]="params[f.key] || ''" (ngModelChange)="set(f.key, $event)"><option value="">All</option><option *ngFor="let o of f.options" [value]="o.value">{{ o.label }}</option></select></label>
        </ng-container></div>
      <ng-container *ngIf="page && !error; else wait">
        <div class="table-wrap" *ngIf="page.data.length; else none" [class.busy]="busy"><table>
          <thead><tr><th *ngFor="let c of r.columns" [class.num]="c.type === 'money' || c.type === 'number'">{{ c.label }}</th><th *ngIf="r.edit || r.actions"><span class="sr">Actions</span></th></tr></thead>
          <tbody><tr *ngFor="let row of page.data"><td *ngFor="let c of r.columns; let first = first" [class.num]="c.type === 'money' || c.type === 'number'">
            <a *ngIf="first && r.link; else cell" [routerLink]="r.link(row)"><ng-container *ngTemplateOutlet="cell"></ng-container></a>
            <ng-template #cell><ng-container [ngSwitch]="c.type"><app-status *ngSwitchCase="'status'" [value]="c.value(row)"></app-status><ng-container *ngSwitchCase="'money'">{{ c.value(row) | money: (c.currency ? c.currency(row) : undefined) }}</ng-container><ng-container *ngSwitchCase="'date'">{{ c.value(row) | date: 'd MMM y, h:mm a' }}</ng-container><app-zoom-photo *ngSwitchCase="'photo'" [url]="c.value(row)" [name]="row.title || row.name || ''"></app-zoom-photo><ng-container *ngSwitchDefault>{{ c.value(row) }}</ng-container></ng-container></ng-template>
            <small class="muted" *ngIf="c.sub && c.sub(row) as s">{{ s }}</small></td>
            <td class="row-actions" *ngIf="r.edit || r.actions"><button type="button" class="link" *ngIf="r.edit && (!r.canEdit || r.canEdit(row))" (click)="open(row)">Edit</button><ng-container *ngFor="let a of r.actions"><button type="button" class="link" *ngIf="!a.show || a.show(row)" (click)="act(a, row)">{{ a.label }}</button></ng-container></td></tr></tbody></table></div>
        <app-pager [info]="page.pagination" (go)="set('page', $event)"></app-pager></ng-container>
      <ng-template #none><app-empty icon="list" [title]="filtered ? 'Nothing matches these filters' : 'Nothing here yet'"></app-empty></ng-template>
      <ng-template #wait><app-loader [error]="error" (retry)="reload.next()"></app-loader></ng-template>
      <app-form-panel *ngIf="panel" [panel]="panel" (closed)="panel = undefined" (saved)="panel = undefined; reload.next()"></app-form-panel>
    </ng-container>`,
})
export class ResourcePageComponent implements OnInit {
  r?: Resource;
  page?: Page<any>;
  params: Params = {};
  panel?: FormPanel;
  busy = false;
  error = '';
  readonly reload = new BehaviorSubject<void>(undefined);
  constructor(private api: ApiService, private route: ActivatedRoute, private router: Router, private resources: ResourcesService) {}

  ngOnInit(): void {
    this.r = this.resources.get(this.route.snapshot.data['resource']);
    combineLatest([this.route.queryParams, this.reload]).pipe(
      switchMap(([params]) => {
        this.params = params;
        this.busy = true;
        this.error = '';
        const source = this.r!.load
          ? this.r!.load().pipe(map((data) => ({ data, pagination: { page: 1, limit: data.length, total: data.length, pages: 1 } })))
          : this.api.list<any>(this.r!.path, { limit: 25, ...params });
        return source.pipe(catchError((e) => { this.error = errorMessage(e); return of(undefined); }));
      }),
    ).subscribe((page) => { this.busy = false; if (page) { this.r!.prepare?.(page.data); this.page = page; } });
  }
  get filtered(): boolean { return Object.keys(this.params).some((k) => k !== 'page'); }
  set(key: string, value: unknown): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { page: null, [key]: value || null }, queryParamsHandling: 'merge' });
  }
  open(row?: any): void {
    const r = this.r!;
    const path = r.savePath ?? r.path;
    const body = r.toBody ?? ((b: any) => b);
    this.panel = {
      title: row ? `Edit ${r.singular}` : `Add ${r.singular}`, fields: r.fields!, value: row && (r.toForm ? r.toForm(row) : row), submit: 'Save',
      run: (b) => (row ? this.api.patch(`${path}/${row._id}`, body(b)) : this.api.post(path, body(b))),
    };
  }
  act(a: RowAction, row: any): void { this.panel = a.panel(row); }
}

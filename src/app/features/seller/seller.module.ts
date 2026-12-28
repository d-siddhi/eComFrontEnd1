import { Component, NgModule, OnInit } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api.service';
import { Shop } from '../../core/models';
import { FormPanel } from '../../shared/dialogs';
import { SharedModule } from '../../shared/shared.module';
import { AreaLayoutComponent } from '../admin/admin-layout.component';
import { AreaModule } from '../admin/area.module';
import { Area } from '../admin/pages';
import { ProductEditorComponent } from '../admin/product-editor.component';
import { ResourcePageComponent } from '../admin/resource-page.component';

const AREA: Area = {
  name: 'seller', url: '/seller',
  pages: [
    { path: '', label: 'Overview', icon: 'home', group: '', can: ['products.own'] }, { path: 'products', label: 'Products', icon: 'tag', group: '', can: ['products.own'], resource: 'sellerProducts' },
    { path: 'inventory', label: 'Inventory', icon: 'box', group: '', can: ['products.own'], resource: 'inventory' }, { path: 'stock-movements', label: 'Stock movements', icon: 'list', group: '', can: ['products.own'], resource: 'movements' },
    { path: 'orders', label: 'Orders', icon: 'truck', group: '', can: ['sales.own'], resource: 'sellerOrders' }, { path: 'shop', label: 'Shop details', icon: 'store', group: '', can: ['products.own'] },
  ],
};
interface Summary { products: Record<string, number>; openOrders: number; lowStock: number; last30Days: { orders: number; units: number; value: number }; }

@Component({
  template: `
    <h1>Overview</h1>
    <ng-container *ngIf="data as d; else wait"><section class="today"><div><span>Sales in the last 30 days</span><strong>{{ d.last30Days.value | money }}</strong><span>{{ d.last30Days.units }} {{ d.last30Days.units === 1 ? 'item' : 'items' }} in {{ d.last30Days.orders }} {{ d.last30Days.orders === 1 ? 'order' : 'orders' }}</span></div>
        <ul class="todo"><li><a routerLink="/seller/orders"><b>{{ d.openOrders }}</b> orders being prepared</a></li><li><a routerLink="/seller/inventory" [queryParams]="{ lowStock: true }"><b>{{ d.lowStock }}</b> products running low</a></li>
          <li><a routerLink="/seller/products" [queryParams]="{ status: 'active' }"><b>{{ d.products['active'] || 0 }}</b> products on sale</a></li><li><a routerLink="/seller/products" [queryParams]="{ status: 'draft' }"><b>{{ d.products['draft'] || 0 }}</b> drafts to finish</a></li></ul></section>
      <a class="btn primary" routerLink="/seller/products/new"><app-icon name="plus" [size]="16"></app-icon> Add product</a></ng-container>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template>`,
})
export class SellerOverviewComponent implements OnInit {
  data?: Summary;
  error = '';
  constructor(private api: ApiService) {}
  ngOnInit(): void { this.load(); }
  load(): void { this.error = ''; this.api.get<Summary>('/seller/summary').subscribe({ next: (d) => (this.data = d), error: (e) => (this.error = errorMessage(e)) }); }
}

@Component({
  template: `
    <ng-container *ngIf="shop as s; else wait"><div class="section-head"><div><h1>{{ s.shopName }}</h1><p class="muted">Shown on your products. Contact support to change the name.</p></div><app-status [value]="s.status"></app-status></div>
      <dl class="specs"><div><dt>About</dt><dd>{{ s.description || 'Nothing yet' }}</dd></div><div><dt>Phone</dt><dd>{{ s.phone }}</dd></div><div><dt>City</dt><dd>{{ s.city }}</dd></div><div><dt>Tax number</dt><dd>{{ s.taxNumber || 'Not given' }}</dd></div></dl>
      <button type="button" class="btn" (click)="edit()">Edit details</button> <a class="btn" routerLink="/products" [queryParams]="{ seller: s.user }">See my shop as customers do</a></ng-container>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template>
    <app-form-panel *ngIf="panel" [panel]="panel" (closed)="panel = undefined" (saved)="panel = undefined; load()"></app-form-panel>`,
})
export class ShopComponent implements OnInit {
  shop?: Shop;
  panel?: FormPanel;
  error = '';
  constructor(private api: ApiService) {}
  ngOnInit(): void { this.load(); }
  load(): void { this.error = ''; this.api.get<Shop>('/seller/shop').subscribe({ next: (s) => (this.shop = s), error: (e) => (this.error = errorMessage(e)) }); }
  edit(): void {
    this.panel = { title: 'Shop details', submit: 'Save', value: this.shop, run: (b) => this.api.patch('/seller/shop', b),
      fields: [{ key: 'description', label: 'About your shop', type: 'textarea' }, { key: 'phone', label: 'Phone', required: true }, { key: 'city', label: 'City', required: true }, { key: 'taxNumber', label: 'Tax number' }] };
  }
}

const routes: Routes = [{
  path: '', component: AreaLayoutComponent, data: { area: AREA }, children: [
    { path: '', component: SellerOverviewComponent, title: 'My shop' },
    ...AREA.pages.filter((p) => p.resource).map((p) => ({ path: p.path, component: ResourcePageComponent, title: p.label, data: { resource: p.resource } })),
    { path: 'products/new', component: ProductEditorComponent, title: 'Add product', data: { base: '/seller' } },
    { path: 'products/:id', component: ProductEditorComponent, title: 'Product', data: { base: '/seller' } },
    { path: 'shop', component: ShopComponent, title: 'Shop details' },
    { path: '**', redirectTo: '' },
  ],
}];

@NgModule({ declarations: [SellerOverviewComponent, ShopComponent], imports: [SharedModule, AreaModule, RouterModule.forChild(routes)] })
export class SellerModule {}

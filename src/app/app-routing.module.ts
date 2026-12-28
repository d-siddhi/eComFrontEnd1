import { Injectable, NgModule } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterModule, RouterStateSnapshot, Routes, TitleStrategy } from '@angular/router';
import { environment } from '../environments/environment';
import { AuthGuard, OwnRecordsGuard, PermissionGuard } from './core/guards';
import { AccountLayoutComponent } from './layout/account-layout.component';
import { NotFoundComponent } from './layout/not-found.component';
import { StoreLayoutComponent } from './layout/store-layout.component';

const routes: Routes = [
  { path: 'seller', canActivate: [PermissionGuard], data: { can: ['products.own'], otherwise: '/sell' }, loadChildren: () => import('./features/seller/seller.module').then((m) => m.SellerModule) },
  { path: 'deliveries', canActivate: [PermissionGuard], data: { can: ['deliveries.own'] }, loadChildren: () => import('./features/deliveries/deliveries.module').then((m) => m.DeliveriesModule) },
  { path: 'admin', canActivate: [PermissionGuard], data: { can: ['admin.access'] }, loadChildren: () => import('./features/admin/admin.module').then((m) => m.AdminModule) },
  {
    path: '',
    component: StoreLayoutComponent,
    children: [
      { path: '', pathMatch: 'full', loadChildren: () => import('./features/home/home.module').then((m) => m.HomeModule) },
      { path: 'auth', loadChildren: () => import('./features/auth/auth.module').then((m) => m.AuthModule) },
      { path: 'cart', title: 'Cart', canActivate: [AuthGuard], loadChildren: () => import('./features/cart/cart.module').then((m) => m.CartModule) },
      { path: 'checkout', title: 'Checkout', canActivate: [AuthGuard], loadChildren: () => import('./features/checkout/checkout.module').then((m) => m.CheckoutModule) },
      {
        path: '',
        component: AccountLayoutComponent,
        children: [
          { path: 'profile', canActivate: [AuthGuard], loadChildren: () => import('./features/account/account.module').then((m) => m.AccountModule) },
          { path: 'orders', canActivate: [AuthGuard], loadChildren: () => import('./features/orders/orders.module').then((m) => m.OrdersModule) },
          { path: 'sell', title: 'Sell with us', canActivate: [AuthGuard], loadChildren: () => import('./features/sell/sell.module').then((m) => m.SellModule) },
          { path: 'wishlist', title: 'Wishlist', canActivate: [AuthGuard], loadChildren: () => import('./features/wishlist/wishlist.module').then((m) => m.WishlistModule) },
          { path: 'payments', title: 'Payments', canActivate: [AuthGuard, OwnRecordsGuard], data: { readsAll: 'payments.manage', adminUrl: '/admin/payments' }, loadChildren: () => import('./features/payments/payments.module').then((m) => m.PaymentsModule) },
          { path: 'returns', title: 'Returns', canActivate: [AuthGuard], loadChildren: () => import('./features/returns/returns.module').then((m) => m.ReturnsModule) },
          { path: 'support', title: 'Support', canActivate: [AuthGuard, OwnRecordsGuard], data: { readsAll: 'support.manage', adminUrl: '/admin/tickets' }, loadChildren: () => import('./features/support/support.module').then((m) => m.SupportModule) },
        ],
      },
      { path: '', loadChildren: () => import('./features/catalogue/catalogue.module').then((m) => m.CatalogueModule) },
      { path: '**', component: NotFoundComponent, title: 'Page not found' },
    ],
  },
];

@Injectable({ providedIn: 'root' })
export class StoreTitleStrategy extends TitleStrategy {
  constructor(private title: Title) { super(); }
  override updateTitle(state: RouterStateSnapshot): void {
    const page = this.buildTitle(state);
    this.title.setTitle(page ? `${page} · ${environment.storeName}` : environment.storeName);
  }
}

@NgModule({
  imports: [RouterModule.forRoot(routes, { scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' })],
  exports: [RouterModule],
  providers: [{ provide: TitleStrategy, useExisting: StoreTitleStrategy }],
})
export class AppRoutingModule {}

import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { Permission } from '../../core/constants';
import { PermissionGuard } from '../../core/guards';
import { SharedModule } from '../../shared/shared.module';
import { AreaLayoutComponent } from './admin-layout.component';
import { AreaModule } from './area.module';
import { BarsComponent, ColumnsComponent, DonutComponent, SparkComponent, StackComponent, TrendComponent } from './charts';
import { DashboardComponent } from './dashboard.component';
import { OrderAdminComponent } from './order-admin.component';
import { AdminOverviewComponent } from './overview.component';
import { ADMIN_AREA, ADMIN_PAGES, REPORTS } from './pages';
import { ProductEditorComponent } from './product-editor.component';
import { ReportsComponent } from './reports.component';
import { ResourcePageComponent } from './resource-page.component';
import { ReturnAdminComponent } from './return-admin.component';
import { RolesComponent } from './roles.component';
import { StoreSettingsComponent } from './settings.component';
import { TicketAdminComponent } from './ticket-admin.component';

const guarded = (path: string, component: any, title: string, can: Permission[], data = {}) => ({ path, component, title, canActivate: [PermissionGuard], data: { can, otherwise: '/admin', ...data } });

const routes: Routes = [{
  path: '', component: AreaLayoutComponent, data: { area: ADMIN_AREA }, children: [
    { path: '', component: AdminOverviewComponent, title: 'Admin' },
    guarded('dashboard', DashboardComponent, 'Dashboard', ['dashboard.view']),
    ...ADMIN_PAGES.filter((p) => p.resource).map((p) => guarded(p.path, ResourcePageComponent, p.label, p.can, { resource: p.resource })),
    guarded('products/new', ProductEditorComponent, 'Add product', ['products.manage']),
    guarded('products/:id', ProductEditorComponent, 'Product', ['products.manage']),
    guarded('orders/:id', OrderAdminComponent, 'Order', ['orders.view']),
    guarded('returns/:id', ReturnAdminComponent, 'Return', ['returns.view']),
    guarded('tickets/:id', TicketAdminComponent, 'Ticket', ['support.manage']),
    guarded('reports', ReportsComponent, 'Reports', REPORTS),
    guarded('roles', RolesComponent, 'Roles and access', ['users.manage']),
    guarded('settings', StoreSettingsComponent, 'Settings', ['settings.manage']),
    { path: '**', redirectTo: '' },
  ],
}];

@NgModule({
  declarations: [AdminOverviewComponent, BarsComponent, ColumnsComponent, DashboardComponent, DonutComponent, OrderAdminComponent, ReportsComponent, ReturnAdminComponent, RolesComponent, SparkComponent, StackComponent, StoreSettingsComponent, TicketAdminComponent, TrendComponent],
  imports: [SharedModule, AreaModule, RouterModule.forChild(routes)],
})
export class AdminModule {}

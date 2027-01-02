import { Permission } from '../../core/constants';

/** One menu entry of a work area. It is shown to people who hold one of the permissions. */
export interface AreaPage { path: string; label: string; icon: string; group: string; can: Permission[]; resource?: string; }
export interface Area { name: string; url: string; pages: AreaPage[]; }
export const GROUPS = ['', 'Sales', 'Catalogue', 'Stock', 'Marketing', 'People', 'Store'];
export const REPORTS: Permission[] = ['reports.sales', 'reports.orders', 'reports.payments', 'reports.returns', 'reports.inventory'];

/** Menu, routes and access in one place. The permissions match the backend routes. */
export const ADMIN_PAGES: AreaPage[] = [
  { path: '', label: 'Overview', icon: 'home', group: '', can: ['admin.access'] },
  { path: 'dashboard', label: 'Dashboard', icon: 'chart', group: '', can: ['dashboard.view'] },
  { path: 'orders', label: 'Orders', icon: 'box', group: 'Sales', can: ['orders.view'], resource: 'orders' },
  { path: 'shipments', label: 'Shipments', icon: 'truck', group: 'Sales', can: ['shipments.manage'], resource: 'shipments' },
  { path: 'returns', label: 'Returns', icon: 'undo', group: 'Sales', can: ['returns.view'], resource: 'returns' },
  { path: 'payments', label: 'Payments', icon: 'card', group: 'Sales', can: ['payments.manage'], resource: 'payments' },
  { path: 'refunds', label: 'Refunds', icon: 'card', group: 'Sales', can: ['payments.manage'], resource: 'refunds' },
  { path: 'products', label: 'Products', icon: 'tag', group: 'Catalogue', can: ['products.manage'], resource: 'products' },
  { path: 'categories', label: 'Categories', icon: 'list', group: 'Catalogue', can: ['catalogue.manage'], resource: 'categories' },
  { path: 'brands', label: 'Brands', icon: 'star', group: 'Catalogue', can: ['catalogue.manage'], resource: 'brands' },
  { path: 'inventory', label: 'Inventory', icon: 'store', group: 'Stock', can: ['inventory.manage'], resource: 'inventory' },
  { path: 'stock-movements', label: 'Stock movements', icon: 'list', group: 'Stock', can: ['inventory.manage'], resource: 'movements' },
  { path: 'coupons', label: 'Coupons', icon: 'tag', group: 'Marketing', can: ['marketing.manage'], resource: 'coupons' },
  { path: 'promotions', label: 'Promotions', icon: 'star', group: 'Marketing', can: ['marketing.manage'], resource: 'promotions' },
  { path: 'banners', label: 'Banners', icon: 'image', group: 'Marketing', can: ['marketing.manage'], resource: 'banners' },
  { path: 'tickets', label: 'Support tickets', icon: 'chat', group: 'People', can: ['support.manage'], resource: 'tickets' },
  { path: 'reviews', label: 'Reviews', icon: 'star', group: 'People', can: ['support.manage'], resource: 'reviews' },
  { path: 'sellers', label: 'Sellers', icon: 'store', group: 'People', can: ['sellers.manage'], resource: 'sellers' },
  { path: 'users', label: 'Users', icon: 'users', group: 'People', can: ['users.manage'], resource: 'users' },
  { path: 'roles', label: 'Roles and access', icon: 'lock', group: 'People', can: ['users.manage'] },
  { path: 'reports', label: 'Reports', icon: 'chart', group: 'Store', can: REPORTS },
  { path: 'delivery-zones', label: 'Delivery zones', icon: 'pin', group: 'Store', can: ['delivery.manage'], resource: 'zones' },
  { path: 'delivery-methods', label: 'Delivery methods', icon: 'truck', group: 'Store', can: ['delivery.manage'], resource: 'methods' },
  { path: 'settings', label: 'Settings', icon: 'gear', group: 'Store', can: ['settings.manage'] },
  { path: 'audit-log', label: 'Audit log', icon: 'lock', group: 'Store', can: ['audit.view'], resource: 'audit' },
];
export const ADMIN_AREA: Area = { name: 'admin', url: '/admin', pages: ADMIN_PAGES };

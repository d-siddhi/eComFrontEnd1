import { Injectable } from '@angular/core';
import { forkJoin, Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import {
  ADMINISTRATOR_ROLES, humanize, ORDER_STATUSES, RETURN_STATUSES, roleOptions, ROLES, SHIPMENT_NEXT, SHIPMENT_STATUSES, TICKET_STATUSES, toOptions,
} from '../../core/constants';
import { Category, Option } from '../../core/models';
import { FormPanel } from '../../shared/dialogs';
import { Field } from '../../shared/fields';
import { Filter, Resource } from './resource';

const ACTIVE = toOptions(['active', 'inactive']);
const dates: Filter[] = [{ key: 'from', label: 'From', type: 'date' }, { key: 'to', label: 'To', type: 'date' }];
const discountText = (r: any) => (r.discountType === 'percentage' ? `${r.discountValue}%` : `${r.discountValue} off`);
const liveState = (r: any) => (!r.isActive ? 'inactive' : r.endsAt && new Date(r.endsAt) <= new Date() ? 'expired' : r.startsAt && new Date(r.startsAt) > new Date() ? 'scheduled' : 'active');
const person = (u: any) => (u ? `${u.firstName} ${u.lastName ?? ''}`.trim() : '');
const options = (v: any) => (v?.attributes ?? []).map((a: any) => a.value).join(', ');

@Injectable()
export class ResourcesService {
  constructor(private api: ApiService, private auth: AuthService) {}

  get(name: string): Resource { return this.all()[name](); }

  /** Every category as a flat list, indented by level. */
  categories(): Observable<Option[]> { return this.flatCategories().pipe(map((l) => l.map((c) => ({ value: c._id, label: c.path })))); }
  brands(): Observable<Option[]> { return this.api.list<any>('/brands', { limit: 100 }).pipe(map((p) => p.data.map((b) => ({ value: b._id, label: b.name })))); }
  partners(): Observable<Option[]> { return this.api.get<any[]>('/delivery-partners').pipe(map((l) => l.map((u) => ({ value: u._id, label: person(u) })))); }
  findProducts = (q: string): Observable<Option[]> => this.api.list<any>(this.auth.can('products.own') ? '/seller/products' : '/products', { q, limit: 10 }).pipe(map((p) => p.data.map((x) => ({ value: x._id, label: `${x.name} (${x.sku})` }))));
  productName = (id: string): Observable<Option> => this.api.get<any>(`/products/${id}`).pipe(map((p) => ({ value: id, label: p.name })));

  private flatCategories(): Observable<(Category & { path: string })[]> {
    const walk = (list: Category[], prefix: string): (Category & { path: string })[] => list.flatMap((c) => [{ ...c, path: prefix + c.name }, ...walk(c.children ?? [], `${prefix}${c.name} › `)]);
    return this.api.get<Category[]>('/categories').pipe(map((l) => walk(l, '')));
  }
  private agents(): Observable<Option[]> {
    const me = { value: this.auth.user!.id, label: 'Me' };
    if (!this.auth.can('users.manage')) return of([me]);
    return forkJoin(['customer_support', ...ADMINISTRATOR_ROLES].map((role) => this.api.list<any>('/admin/users', { role, limit: 100 }))).pipe(
      map((pages) => [me, ...pages.flatMap((p) => p.data).filter((u, i, a) => u._id !== me.value && u.accountStatus === 'active' && a.findIndex((x) => x._id === u._id) === i).map((u) => ({ value: u._id, label: person(u) }))]),
      catchError(() => of([me])),
    );
  }
  assignPanel(t: any): FormPanel {
    return { title: `Assign ${t.ticketNumber}`, submit: 'Save', done: 'Ticket updated', value: { assignedTo: t.assignedTo?._id ?? t.assignedTo, priority: t.priority },
      fields: [{ key: 'assignedTo', label: 'Assigned to', type: 'select', options: this.agents() }, { key: 'priority', label: 'Priority', type: 'select', required: true, options: toOptions(['low', 'normal', 'high', 'urgent']) }],
      run: (b) => this.api.patch(`/support/tickets/${t._id}`, b) };
  }
  shipmentStatusPanel(s: any): FormPanel {
    return { title: 'Update shipment', submit: 'Update', done: 'Shipment updated', intro: `Now: ${humanize(s.status)}. The order and the customer are updated as well.`,
      fields: [{ key: 'status', label: 'New status', type: 'select', required: true, options: toOptions(SHIPMENT_NEXT[s.status] ?? []) }, { key: 'location', label: 'Location' }, { key: 'note', label: 'Note', type: 'textarea', hint: 'Needed for a failed delivery' }],
      run: (b) => this.api.patch(`/shipments/${s._id}/status`, b) };
  }
  shipmentDetailsPanel(s: any): FormPanel {
    return { title: 'Edit tracking details', submit: 'Save', value: s, run: (b) => this.api.patch(`/shipments/${s._id}`, b),
      fields: [{ key: 'courier', label: 'Courier', required: true }, { key: 'trackingNumber', label: 'Tracking number', required: !!s.trackingNumber }, { key: 'trackingUrl', label: 'Tracking link', required: !!s.trackingUrl }, { key: 'estimatedDeliveryAt', label: 'Expected delivery', type: 'datetime' }] };
  }

  partnerPanel(s: any): FormPanel {
    return { title: 'Delivery partner', submit: 'Save', done: 'Delivery partner saved', intro: 'They see the address and record the delivery themselves.', value: { deliveryPartner: s.deliveryPartner },
      fields: [{ key: 'deliveryPartner', label: 'Delivery partner', type: 'select', nullable: true, options: this.partners(), hint: 'Leave empty when a courier company delivers. Add partners under Users.' }], run: (b) => this.api.patch(`/shipments/${s._id}/assign`, b) };
  }

  private discountFields(): Field[] {
    return [
      { key: 'discountType', label: 'Discount type', type: 'select', required: true, half: true, options: [{ value: 'percentage', label: 'Percentage' }, { value: 'fixed', label: 'Fixed amount' }], default: 'percentage' },
      { key: 'discountValue', label: 'Discount', type: 'number', required: true, min: 0.01, half: true },
      { key: 'startsAt', label: 'Starts', type: 'datetime', required: true, half: true, default: new Date().toISOString() }, { key: 'endsAt', label: 'Ends', type: 'datetime', required: true, half: true },
      { key: 'products', label: 'Only these products', type: 'picker', search: this.findProducts, resolve: this.productName, hint: 'Leave products and categories empty to include everything' },
      { key: 'categories', label: 'Only these categories', type: 'checklist', options: this.categories() },
      { key: 'customerGroups', label: 'Only these customer groups', type: 'tags', hint: 'Separate with commas. New customers are in “regular”.' },
      { key: 'isActive', label: 'Active', type: 'checkbox', default: true },
    ];
  }

  private all(): Record<string, () => Resource> {
    const { api } = this;
    return {
      orders: () => ({
        title: 'Orders', path: '/orders', link: (o) => ['/admin/orders', o._id],
        filters: [{ key: 'q', label: 'Order, name or email', type: 'search' }, { key: 'status', label: 'Status', options: toOptions(ORDER_STATUSES) }, { key: 'paymentStatus', label: 'Payment', options: toOptions(['pending', 'paid', 'failed', 'partially_refunded', 'refunded']) }, ...dates],
        columns: [{ label: 'Order', value: (o) => o.orderNumber, sub: (o) => `${o.items.length} ${o.items.length === 1 ? 'line' : 'lines'}` }, { label: 'Customer', value: (o) => o.customer.name, sub: (o) => o.customer.email }, { label: 'Placed', type: 'date', value: (o) => o.createdAt }, { label: 'Status', type: 'status', value: (o) => o.status }, { label: 'Payment', type: 'status', value: (o) => o.paymentStatus, sub: (o) => humanize(o.paymentMethod) }, { label: 'Total', type: 'money', value: (o) => o.totals.grandTotal, currency: (o) => o.currency }],
      }),
      shipments: () => ({
        title: 'Shipments', intro: 'Create a shipment from a packed order. Update it here as it travels.', path: '/shipments', link: (s) => ['/admin/orders', s.order?._id],
        filters: [{ key: 'q', label: 'Tracking or shipment number', type: 'search' }, { key: 'status', label: 'Status', options: toOptions(SHIPMENT_STATUSES) }],
        columns: [{ label: 'Order', value: (s) => s.order?.orderNumber, sub: (s) => s.shipmentNumber }, { label: 'Courier', value: (s) => s.courier, sub: (s) => s.trackingNumber }, { label: 'Delivery partner', value: (s) => person(s.deliveryPartner) || 'Not assigned' }, { label: 'Going to', value: (s) => s.order?.shippingAddress?.city, sub: (s) => s.order?.shippingAddress?.postalCode }, { label: 'Status', type: 'status', value: (s) => s.status, sub: (s) => s.exceptionReason }, { label: 'Expected', type: 'date', value: (s) => s.estimatedDeliveryAt }],
        actions: [{ label: 'Update status', show: (s) => !!SHIPMENT_NEXT[s.status], panel: (s) => this.shipmentStatusPanel(s) }, { label: 'Edit details', show: (s) => !!SHIPMENT_NEXT[s.status], panel: (s) => this.shipmentDetailsPanel(s) }, { label: 'Assign', show: (s) => !!SHIPMENT_NEXT[s.status], panel: (s) => this.partnerPanel(s) }],
      }),
      returns: () => ({
        title: 'Returns', path: '/returns', link: (r) => ['/admin/returns', r._id], filters: [{ key: 'status', label: 'Status', options: toOptions(RETURN_STATUSES) }],
        columns: [{ label: 'Return', value: (r) => r.returnNumber, sub: (r) => r.order?.orderNumber }, { label: 'Items', value: (r) => r.items.map((i: any) => `${i.quantity} × ${i.name}`).join(', ') }, { label: 'Wants', value: (r) => humanize(r.type) }, { label: 'Status', type: 'status', value: (r) => r.status }, { label: 'Requested', type: 'date', value: (r) => r.createdAt }],
      }),
      payments: () => ({
        title: 'Payments', path: '/payments', filters: [{ key: 'status', label: 'Status', options: toOptions(['initiated', 'pending', 'success', 'failed']) }, { key: 'method', label: 'Method', options: toOptions(['cod', 'online']) }, ...dates],
        columns: [{ label: 'Order', value: (p) => p.order?.orderNumber }, { label: 'Reference', value: (p) => p.providerReference, sub: (p) => p.failureReason }, { label: 'Method', value: (p) => humanize(p.method) }, { label: 'Date', type: 'date', value: (p) => p.createdAt }, { label: 'Status', type: 'status', value: (p) => p.status }, { label: 'Amount', type: 'money', value: (p) => p.amount, currency: (p) => p.currency }, { label: 'Refunded', type: 'money', value: (p) => p.refundedAmount, currency: (p) => p.currency }],
        link: (p) => ['/admin/orders', p.order?._id],
        actions: [{ label: 'Refund', show: (p) => p.status === 'success' && p.refundReserved < p.amount, panel: (p) => ({
          title: `Refund ${p.order?.orderNumber}`, intro: 'This creates a request. Approve it under Refunds to send the money.', submit: 'Request refund', done: 'Refund requested',
          fields: [{ key: 'amount', label: 'Amount', type: 'number', required: true, min: 0.01, max: Math.round((p.amount - p.refundReserved) * 100) / 100, hint: `Up to ${Math.round((p.amount - p.refundReserved) * 100) / 100} ${p.currency}` }, { key: 'reason', label: 'Reason', type: 'textarea', required: true }],
          run: (b) => api.post('/refunds', { ...b, paymentId: p._id }) }) }],
      }),
      refunds: () => ({
        title: 'Refunds', path: '/refunds', filters: [{ key: 'status', label: 'Status', options: toOptions(['requested', 'processing', 'success', 'failed', 'rejected']) }, ...dates],
        columns: [{ label: 'Refund', value: (r) => r.refundNumber, sub: (r) => r.order?.orderNumber }, { label: 'Reason', value: (r) => r.reason, sub: (r) => r.decisionNote }, { label: 'Requested', type: 'date', value: (r) => r.createdAt }, { label: 'Status', type: 'status', value: (r) => r.status, sub: (r) => r.lastError || r.providerReference }, { label: 'Amount', type: 'money', value: (r) => r.amount, currency: (r) => r.currency }],
        actions: [{ label: 'Approve', show: (r) => r.status === 'requested' || (r.status === 'processing' && r.lastError), panel: (r) => ({ title: `Approve ${r.refundNumber}`, intro: `${r.amount} ${r.currency} will be returned to the customer. This cannot be undone.`, submit: 'Approve refund', done: 'Refund processed',
          fields: [{ key: 'reference', label: 'Bank or cash reference', hint: 'Needed when the order was paid in cash on delivery' }, { key: 'note', label: 'Note', type: 'textarea' }], run: (b) => api.patch(`/refunds/${r._id}/decision`, { ...b, decision: 'approve' }) }) },
        { label: 'Reject', show: (r) => r.status === 'requested', panel: (r) => ({ title: `Reject ${r.refundNumber}`, submit: 'Reject refund', danger: true, done: 'Refund rejected', fields: [{ key: 'note', label: 'Reason', type: 'textarea', required: true }], run: (b) => api.patch(`/refunds/${r._id}/decision`, { ...b, decision: 'reject' }) }) }],
      }),
      products: () => ({
        title: 'Products', singular: 'product', createLink: '/admin/products/new', path: '/products', link: (p) => ['/admin/products', p._id],
        filters: [{ key: 'q', label: 'Name, SKU or keyword', type: 'search' }, { key: 'status', label: 'Status', options: toOptions(['draft', 'active', 'inactive']) }],
        columns: [{ label: 'Name', value: (p) => p.name, sub: (p) => p.sku }, { label: 'Sold by', value: (p) => p.soldBy || 'The store' }, { label: 'Category', value: (p) => p.category?.name, sub: (p) => p.brand?.name }, { label: 'Status', type: 'status', value: (p) => p.status }, { label: 'Available', type: 'number', value: (p) => p.availableQuantity }, { label: 'Sold', type: 'number', value: (p) => p.soldCount }, { label: 'Price', type: 'money', value: (p) => p.price }],
      }),
      categories: () => ({
        title: 'Categories', singular: 'category', path: '/categories', create: true, edit: true, load: () => this.flatCategories(),
        columns: [{ label: 'Category', value: (c) => c.path }, { label: 'Web address', value: (c) => c.slug }, { label: 'Order', type: 'number', value: (c) => c.sortOrder }, { label: 'Status', type: 'status', value: (c) => c.status }],
        fields: [{ key: 'name', label: 'Name', required: true }, { key: 'parent', label: 'Inside', type: 'select', nullable: true, options: this.categories() }, { key: 'imageUrl', label: 'Image', type: 'image' }, { key: 'description', label: 'Description', type: 'textarea' }, { key: 'slug', label: 'Web address', hint: 'Made from the name if left empty', only: 'create' }, { key: 'sortOrder', label: 'Sort order', type: 'number', min: 0, half: true, hint: 'Lower numbers come first' }, { key: 'status', label: 'Status', type: 'select', required: true, half: true, options: ACTIVE, default: 'active' }],
      }),
      brands: () => ({
        title: 'Brands', singular: 'brand', path: '/brands', create: true, edit: true,
        columns: [{ label: 'Brand', value: (b) => b.name, sub: (b) => b.slug }, { label: 'Website', value: (b) => b.websiteUrl }, { label: 'Status', type: 'status', value: (b) => b.status }],
        fields: [{ key: 'name', label: 'Name', required: true }, { key: 'logoUrl', label: 'Logo', type: 'image' }, { key: 'description', label: 'Description', type: 'textarea' }, { key: 'websiteUrl', label: 'Website', nullable: false, hint: 'Starting with https://' }, { key: 'status', label: 'Status', type: 'select', required: true, options: ACTIVE, default: 'active' }],
        // An address cannot be sent empty, so an unfilled website is left out.
        toBody: (b) => { if (!b.websiteUrl) delete b.websiteUrl; return b; },
      }),
      inventory: () => ({
        title: 'Inventory', intro: 'Available is what customers can buy: on hand minus reserved for open orders.', path: '/inventory',
        // A product with options also has a record of its own, but customers can only buy the options.
        prepare: (rows) => rows.forEach((i) => (i.unused = !i.variant && !i.onHand && rows.some((x) => x.variant && x.product?._id === i.product?._id))),
        filters: [{ key: 'product', label: 'Product', type: 'picker', search: this.findProducts, resolve: this.productName }, { key: 'lowStock', label: 'Low stock only', type: 'check' }],
        columns: [{ label: 'Product', value: (i) => i.product?.name, sub: (i) => i.variant ? `${i.variant.sku}, ${options(i.variant)}` : i.product?.sku }, { label: 'Location', value: (i) => i.warehouseLocation }, { label: 'On hand', type: 'number', value: (i) => i.onHand }, { label: 'Reserved', type: 'number', value: (i) => i.reserved }, { label: 'Available', type: 'number', value: (i) => i.available }, { label: 'Level', type: 'status', value: (i) => (i.unused ? 'not_used' : i.available <= 0 ? 'out_of_stock' : i.available <= i.lowStockThreshold ? 'low_stock' : 'in_stock'), sub: (i) => (i.unused ? 'Stock is kept per option' : `Alert at ${i.lowStockThreshold}`) }],
        actions: [{ label: 'Record movement', show: (i) => !i.unused, panel: (i) => ({ title: 'Record stock movement', intro: `${i.product?.name}${i.variant ? `, ${options(i.variant)}` : ''}. ${i.onHand} on hand.`, submit: 'Record', done: 'Stock updated',
          fields: [{ key: 'type', label: 'Type', type: 'select', required: true, default: 'receipt', options: [{ value: 'receipt', label: 'Received from supplier' }, { value: 'adjustment', label: 'Count correction' }, { value: 'damage', label: 'Damaged or lost' }, { value: 'return', label: 'Returned to stock' }] }, { key: 'quantity', label: 'Quantity', type: 'number', required: true, hint: 'For a correction, use a minus sign to reduce stock' }, { key: 'reason', label: 'Reason', required: true }, { key: 'supplier', label: 'Supplier', half: true }, { key: 'unitCost', label: 'Cost per unit', type: 'number', min: 0, half: true }, { key: 'referenceId', label: 'Reference' }],
          run: (b) => api.post('/stock-movements', { ...b, product: i.product._id, variant: i.variant?._id ?? null }) }) },
        { label: 'Settings', panel: (i) => ({ title: 'Stock settings', submit: 'Save', value: i, fields: [{ key: 'lowStockThreshold', label: 'Low stock alert at', type: 'number', required: true, min: 0 }, { key: 'warehouseLocation', label: 'Location in the warehouse' }], run: (b) => api.patch(`/inventory/${i._id}`, b) }) }],
      }),
      movements: () => ({
        title: 'Stock movements', path: '/stock-movements', filters: [{ key: 'product', label: 'Product', type: 'picker', search: this.findProducts, resolve: this.productName }, { key: 'type', label: 'Type', options: toOptions(['receipt', 'adjustment', 'damage', 'return', 'reserve', 'release', 'sale']) }, ...dates],
        columns: [{ label: 'When', type: 'date', value: (m) => m.createdAt }, { label: 'Product', value: (m) => m.product?.name, sub: (m) => (m.variant ? `${m.variant.sku}, ${options(m.variant)}` : m.product?.sku) }, { label: 'Type', value: (m) => humanize(m.type), sub: (m) => m.reason }, { label: 'Quantity', type: 'number', value: (m) => m.quantity }, { label: 'On hand after', type: 'number', value: (m) => m.onHandAfter }, { label: 'By', value: (m) => person(m.actor) || 'System' }],
      }),
      coupons: () => ({
        title: 'Coupons', singular: 'coupon', path: '/admin/coupons', create: true, edit: true,
        columns: [{ label: 'Code', value: (c) => c.code, sub: (c) => c.description }, { label: 'Discount', value: discountText, sub: (c) => (c.minOrderValue ? `On ${c.minOrderValue} or more` : '') }, { label: 'Used', type: 'number', value: (c) => c.usedCount, sub: (c) => (c.usageLimit ? `of ${c.usageLimit}` : '') }, { label: 'Ends', type: 'date', value: (c) => c.endsAt }, { label: 'Status', type: 'status', value: liveState }],
        fields: [{ key: 'code', label: 'Code', required: true, hint: 'Letters, numbers, dashes or underscores' }, { key: 'description', label: 'Description' }, ...this.discountFields(), { key: 'minOrderValue', label: 'Minimum order', type: 'number', min: 0, half: true, section: 'Limits' }, { key: 'maxDiscount', label: 'Largest discount', type: 'number', min: 0, nullable: true, half: true }, { key: 'usageLimit', label: 'Total uses', type: 'number', min: 1, nullable: true, half: true, hint: 'Empty for no limit' }, { key: 'perUserLimit', label: 'Uses per customer', type: 'number', min: 1, half: true, default: 1 }, { key: 'combinableWithPromotions', label: 'Can be used on items that already have an offer', type: 'checkbox', default: true }],
      }),
      promotions: () => ({
        title: 'Promotions', intro: 'Applied automatically. Each item gets the single best offer.', singular: 'promotion', path: '/admin/promotions', create: true, edit: true,
        columns: [{ label: 'Name', value: (p) => p.name, sub: (p) => p.description }, { label: 'Discount', value: discountText }, { label: 'Starts', type: 'date', value: (p) => p.startsAt }, { label: 'Ends', type: 'date', value: (p) => p.endsAt }, { label: 'Status', type: 'status', value: liveState }],
        fields: [{ key: 'name', label: 'Name', required: true, hint: 'Customers see this' }, { key: 'description', label: 'Description' }, ...this.discountFields()],
      }),
      banners: () => ({
        title: 'Banners', intro: 'Shown on the home page.', singular: 'banner', path: '/admin/banners', create: true, edit: true,
        columns: [{ label: 'Image', type: 'photo', value: (b) => b.imageUrl }, { label: 'Title', value: (b) => b.title, sub: (b) => b.subtitle }, { label: 'Position', value: (b) => humanize(b.position) }, { label: 'Order', type: 'number', value: (b) => b.sortOrder }, { label: 'Status', type: 'status', value: liveState }],
        fields: [{ key: 'title', label: 'Title', required: true }, { key: 'subtitle', label: 'Text' }, { key: 'imageUrl', label: 'Image', type: 'image', required: true }, { key: 'mobileImageUrl', label: 'Image for phones', type: 'image' }, { key: 'linkUrl', label: 'Link', hint: 'For example /products?category=clothing' }, { key: 'position', label: 'Position', type: 'select', required: true, half: true, default: 'hero', options: toOptions(['hero', 'middle', 'footer']) }, { key: 'sortOrder', label: 'Sort order', type: 'number', min: 0, half: true, default: 0 }, { key: 'startsAt', label: 'Starts', type: 'datetime', nullable: true, half: true }, { key: 'endsAt', label: 'Ends', type: 'datetime', nullable: true, half: true }, { key: 'isActive', label: 'Active', type: 'checkbox', default: true }],
      }),
      zones: () => ({
        title: 'Delivery zones', intro: 'Where the store delivers. An address outside every active zone cannot check out.', singular: 'delivery zone', path: '/admin/delivery-zones', create: true, edit: true,
        columns: [{ label: 'Zone', value: (z) => z.name }, { label: 'Country', value: (z) => z.country }, { label: 'States', value: (z) => z.states.join(', ') || 'All' }, { label: 'Postal codes', value: (z) => z.postalCodePrefixes.slice(0, 6).join(', ') || 'All' }, { label: 'Status', type: 'status', value: liveState }],
        fields: [{ key: 'name', label: 'Name', required: true }, { key: 'country', label: 'Country code', required: true, default: 'IN', hint: 'Two letters, such as IN' }, { key: 'states', label: 'States', type: 'tags', hint: 'Separate with commas. Empty covers the whole country.' }, { key: 'postalCodePrefixes', label: 'Postal codes starting with', type: 'tags', hint: 'For example 411, 412. Empty covers all.' }, { key: 'isActive', label: 'Active', type: 'checkbox', default: true }],
      }),
      methods: () => ({
        title: 'Delivery methods', singular: 'delivery method', path: '/admin/shipping-methods', create: true, edit: true,
        columns: [{ label: 'Method', value: (m) => m.name, sub: (m) => m.description }, { label: 'Time', value: (m) => `${m.minDays} to ${m.maxDays} days` }, { label: 'Cash on delivery', value: (m) => (m.codAvailable ? 'Yes' : 'No') }, { label: 'Charge', type: 'money', value: (m) => m.baseCharge, sub: (m) => (m.freeAbove != null ? `Free from ${m.freeAbove}` : '') }, { label: 'Status', type: 'status', value: liveState }],
        fields: [{ key: 'name', label: 'Name', required: true }, { key: 'description', label: 'Description' }, { key: 'zones', label: 'Zones', type: 'checklist', required: true, options: api.list<any>('/admin/delivery-zones', { limit: 100 }).pipe(map((p) => p.data.map((z) => ({ value: z._id, label: z.name })))) }, { key: 'baseCharge', label: 'Charge', type: 'number', required: true, min: 0, half: true }, { key: 'chargePerKg', label: 'Extra per kg', type: 'number', min: 0, half: true }, { key: 'freeAbove', label: 'Free from order value', type: 'number', min: 0, nullable: true, hint: 'Empty to always charge' }, { key: 'minDays', label: 'Fastest, in days', type: 'number', min: 0, half: true, default: 2 }, { key: 'maxDays', label: 'Slowest, in days', type: 'number', min: 0, half: true, default: 7 }, { key: 'codAvailable', label: 'Allow cash on delivery', type: 'checkbox', default: true }, { key: 'isActive', label: 'Active', type: 'checkbox', default: true }],
      }),
      tickets: () => ({
        title: 'Support tickets', path: '/support/tickets', link: (t) => ['/admin/tickets', t._id], filters: [{ key: 'status', label: 'Status', options: toOptions(TICKET_STATUSES) }, { key: 'priority', label: 'Priority', options: toOptions(['urgent', 'high', 'normal', 'low']) }, { key: 'assignedTo', label: 'Assigned to', options: [{ value: this.auth.user!.id, label: 'Me' }] }],
        columns: [{ label: 'Subject', value: (t) => t.subject, sub: (t) => t.ticketNumber }, { label: 'Customer', value: (t) => person(t.user), sub: (t) => t.user?.email }, { label: 'Topic', value: (t) => humanize(t.category) }, { label: 'Priority', type: 'status', value: (t) => t.priority }, { label: 'Status', type: 'status', value: (t) => t.status, sub: (t) => person(t.assignedTo) }, { label: 'Updated', type: 'date', value: (t) => t.updatedAt }],
        actions: [{ label: 'Assign', show: (t) => t.status !== 'closed', panel: (t) => this.assignPanel(t) }],
      }),
      reviews: () => {
        const moderate = (status: string, label: string, danger = false) => ({ label, show: (r: any) => r.status !== status || r.reportCount > 0, panel: (r: any): FormPanel => ({ title: `${label} this review?`, intro: `${r.rating} stars from ${r.reviewerName}. ${r.title ?? ''} ${r.comment ?? ''}`, submit: label, danger, done: 'Review updated', fields: [{ key: 'note', label: 'Note for the team', type: 'textarea' }], run: (b) => api.patch(`/admin/reviews/${r._id}`, { ...b, status }) }) });
        return {
          title: 'Reviews', path: '/admin/reviews', filters: [{ key: 'status', label: 'Status', options: toOptions(['pending', 'approved', 'rejected']) }, { key: 'reported', label: 'Reported only', type: 'check' as const }],
          columns: [{ label: 'Product', value: (r: any) => r.product?.name, sub: (r: any) => r.reviewerName }, { label: 'Rating', type: 'number' as const, value: (r: any) => r.rating }, { label: 'Review', value: (r: any) => r.title || r.comment || 'Rating only', sub: (r: any) => (r.title ? r.comment : '') }, { label: 'Reports', type: 'number' as const, value: (r: any) => r.reportCount }, { label: 'Status', type: 'status' as const, value: (r: any) => r.status }, { label: 'Sent', type: 'date' as const, value: (r: any) => r.createdAt }],
          actions: [moderate('approved', 'Approve'), moderate('rejected', 'Reject', true)],
        };
      },
      sellers: () => {
        const decide = (decision: string, label: string, from: string[], danger = false) => ({ label, show: (s: any) => from.includes(s.status), panel: (s: any): FormPanel => ({
          title: `${label} ${s.shopName}?`, submit: label, danger, done: 'Seller updated', intro: decision === 'suspended' ? 'The seller loses access and their products leave the store at once.' : decision === 'approved' ? 'The person can list and sell their own products.' : 'The person can correct the application and send it again.',
          fields: [{ key: 'note', label: 'Message to the seller', type: 'textarea', required: danger }], run: (b) => api.patch(`/admin/sellers/${s._id}/decision`, { ...b, decision }) }) });
        return {
          title: 'Sellers', intro: 'People apply from their account. Check the details before you approve a shop.', path: '/admin/sellers', filters: [{ key: 'status', label: 'Status', options: toOptions(['pending', 'approved', 'rejected', 'suspended']) }],
          columns: [{ label: 'Shop', value: (s: any) => s.shopName, sub: (s: any) => s.description }, { label: 'Person', value: (s: any) => person(s.user), sub: (s: any) => s.user?.email }, { label: 'Contact', value: (s: any) => s.phone, sub: (s: any) => s.city }, { label: 'Tax number', value: (s: any) => s.taxNumber }, { label: 'Applied', type: 'date' as const, value: (s: any) => s.createdAt }, { label: 'Status', type: 'status' as const, value: (s: any) => s.status, sub: (s: any) => s.decisionNote }],
          actions: [decide('approved', 'Approve', ['pending', 'rejected', 'suspended']), decide('rejected', 'Reject', ['pending'], true), decide('suspended', 'Suspend', ['approved'], true)],
        };
      },
      sellerProducts: () => ({ ...this.all()['products'](), intro: 'Active products are on sale. Drafts are only visible to you.', path: '/seller/products', createLink: '/seller/products/new', link: (p) => ['/seller/products', p._id],
        columns: this.all()['products']().columns.filter((c) => c.label !== 'Sold by') }),
      sellerOrders: () => ({
        title: 'Orders', intro: 'Orders that contain your products. The store packs and delivers them.', path: '/seller/orders', filters: [{ key: 'status', label: 'Status', options: toOptions(ORDER_STATUSES) }],
        columns: [{ label: 'Order', value: (o) => o.orderNumber }, { label: 'Your items', value: (o) => o.items.map((i: any) => `${i.quantity} × ${i.name}${i.attributes.length ? ` (${options(i)})` : ''}`).join(', ') }, { label: 'Placed', type: 'date', value: (o) => o.createdAt }, { label: 'Going to', value: (o) => o.city, sub: (o) => o.state }, { label: 'Status', type: 'status', value: (o) => o.status }, { label: 'Your total', type: 'money', value: (o) => o.total, currency: (o) => o.currency }],
      }),
      users: () => {
        const manager = this.auth.can('admins.manage');
        const grantable = roleOptions().filter((o) => o.value !== 'seller' && (manager || !ADMINISTRATOR_ROLES.includes(o.value)));
        return {
        title: 'Users', intro: 'Shoppers register themselves. Add staff and delivery partners here.', singular: 'account', path: '/admin/users', create: true, edit: true,
        // Only a super admin changes administrators; the API enforces this too.
        canEdit: (u) => manager || !u.roles.some((r: string) => ADMINISTRATOR_ROLES.includes(r)),
        filters: [{ key: 'q', label: 'Name, email or phone', type: 'search' }, { key: 'role', label: 'Role', options: roleOptions() }, { key: 'accountStatus', label: 'Status', options: toOptions(['active', 'suspended', 'deactivated']) }],
        columns: [{ label: 'Name', value: person, sub: (u) => u.email }, { label: 'Roles', value: (u) => u.roles.map((r: string) => ROLES[r]).join(', '), sub: (u) => u.department }, { label: 'Group', value: (u) => u.customerGroup }, { label: 'Last sign-in', type: 'date', value: (u) => u.lastLoginAt }, { label: 'Status', type: 'status', value: (u) => u.accountStatus }],
        fields: [{ key: 'firstName', label: 'First name', required: true, only: 'create', half: true }, { key: 'lastName', label: 'Last name', only: 'create', half: true }, { key: 'email', label: 'Email', type: 'email', required: true, only: 'create' }, { key: 'phone', label: 'Phone', only: 'create' }, { key: 'password', label: 'Temporary password', type: 'password', required: true, only: 'create', hint: 'At least 8 characters, with a letter and a number' },
          { key: 'roles', label: 'Roles', type: 'checklist', required: true, only: 'create', options: grantable.filter((o) => !['user', 'buyer'].includes(o.value)) }, { key: 'roles', label: 'Roles', type: 'checklist', required: true, only: 'edit', options: grantable, hint: 'The seller role is managed under Sellers' },
          { key: 'accountStatus', label: 'Account', type: 'select', required: true, only: 'edit', options: toOptions(['active', 'suspended', 'deactivated']), hint: 'Anything except active signs the person out at once' }, { key: 'customerGroup', label: 'Customer group', required: true, only: 'edit' }, { key: 'employeeId', label: 'Employee number', half: true }, { key: 'department', label: 'Department', half: true }],
        };
      },
      audit: () => ({
        title: 'Audit log', path: '/admin/audit-logs', filters: [{ key: 'action', label: 'Action', type: 'search' }, { key: 'resourceType', label: 'Record type', options: ['Order', 'Product', 'ProductVariant', 'Category', 'Brand', 'Inventory', 'Shipment', 'Refund', 'ReturnRequest', 'Coupon', 'Promotion', 'Banner', 'DeliveryZone', 'ShippingMethod', 'SupportTicket', 'ProductReview', 'Seller', 'User', 'Setting', 'Report'].map((value) => ({ value, label: value.replace(/([a-z])([A-Z])/g, '$1 $2') })) }, ...dates],
        columns: [{ label: 'When', type: 'date', value: (l) => l.createdAt }, { label: 'Who', value: (l) => l.actorEmail || 'System', sub: (l) => l.ipAddress }, { label: 'Action', value: (l) => l.action, sub: (l) => l.reason }, { label: 'Record', value: (l) => l.resourceType, sub: (l) => l.resourceId }, { label: 'Change', value: (l) => (l.changes ? Object.entries(l.changes).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ').slice(0, 160) : '') }],
      }),
    };
  }
}

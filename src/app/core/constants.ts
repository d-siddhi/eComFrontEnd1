import { Option } from './models';

/** Role names and labels. What a role may do is decided in the backend (config/rbac.js) and arrives with the signed-in user. */
export const ROLES: Record<string, string> = {
  super_admin: 'Super admin', admin: 'Admin', seller: 'Seller', user: 'User', buyer: 'Buyer', delivery: 'Delivery partner',
  product_manager: 'Product manager', order_manager: 'Order manager', inventory_staff: 'Inventory staff', finance_staff: 'Finance staff',
  customer_support: 'Customer support', fulfilment_staff: 'Fulfilment staff', marketing: 'Marketing',
};
/** Only a super admin may give or change these. */
export const ADMINISTRATOR_ROLES = ['super_admin', 'admin'];
export const roleOptions = (keys: string[] = Object.keys(ROLES)): Option[] => keys.map((value) => ({ value, label: ROLES[value] }));

export type Permission =
  | 'orders.place' | 'products.own' | 'sales.own' | 'deliveries.own'
  | 'admin.access' | 'dashboard.view' | 'orders.view' | 'orders.process' | 'shipments.manage' | 'payments.manage'
  | 'returns.view' | 'returns.decide' | 'returns.receive' | 'returns.inspect' | 'returns.replace'
  | 'products.view' | 'products.manage' | 'catalogue.manage' | 'inventory.manage' | 'marketing.manage' | 'support.manage'
  | 'sellers.manage' | 'users.manage' | 'admins.manage'
  | 'reports.sales' | 'reports.orders' | 'reports.payments' | 'reports.returns' | 'reports.inventory'
  | 'delivery.manage' | 'settings.manage' | 'audit.view';

// These mirror config/constants.js in the backend, which has the final say.
/** The server makes an invoice once an order is paid. */
export const hasInvoice = (o: { status: string; paymentStatus: string }): boolean => o.status !== 'cancelled' && ['paid', 'partially_refunded', 'refunded'].includes(o.paymentStatus);
export const ORDER_STATUSES = ['placed', 'confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned'];
export const ORDER_NEXT: Record<string, string[]> = {
  placed: ['confirmed', 'cancelled'], confirmed: ['processing', 'cancelled'], processing: ['packed', 'cancelled'], packed: ['cancelled'],
};
export const SHIPMENT_NEXT: Record<string, string[]> = {
  created: ['dispatched'],
  dispatched: ['in_transit', 'out_for_delivery'],
  in_transit: ['out_for_delivery', 'failed_delivery', 'returned_to_sender'],
  out_for_delivery: ['delivered', 'failed_delivery'],
  failed_delivery: ['out_for_delivery', 'returned_to_sender'],
};
/** Steps a delivery partner can record. */
export const DELIVERY_NEXT: Record<string, string[]> = {
  dispatched: ['out_for_delivery'], in_transit: ['out_for_delivery'], out_for_delivery: ['delivered', 'failed_delivery'], failed_delivery: ['out_for_delivery'],
};
export const SHIPMENT_STATUSES = ['created', 'dispatched', 'in_transit', 'out_for_delivery', 'delivered', 'failed_delivery', 'returned_to_sender', 'cancelled'];
export const RETURN_STATUSES = ['requested', 'under_review', 'info_requested', 'approved', 'rejected', 'item_received', 'inspected', 'refund_completed', 'replacement_completed', 'closed'];
export const TICKET_NEXT: Record<string, string[]> = {
  open: ['in_progress', 'resolved', 'closed'],
  assigned: ['in_progress', 'pending', 'resolved', 'closed'],
  in_progress: ['pending', 'resolved', 'closed'],
  pending: ['in_progress', 'resolved', 'closed'],
  resolved: ['in_progress', 'closed'],
};
export const TICKET_STATUSES = ['open', 'assigned', 'in_progress', 'pending', 'resolved', 'closed'];
export const TICKET_CATEGORIES = ['order', 'payment', 'delivery', 'return', 'product', 'account', 'other'];
export const RETURN_REASONS = ['damaged', 'defective', 'wrong_item', 'not_as_described', 'size_or_fit', 'changed_mind', 'other'];

const LABELS: Record<string, string> = {
  cod: 'Cash on delivery', online: 'Paid online', info_requested: 'More information needed', wrong_item: 'Wrong item received',
  size_or_fit: 'Size or fit', partially_refunded: 'Partly refunded', refund: 'Refund', success: 'Successful',
};
/** Turns an API value such as out_for_delivery into "Out for delivery". */
export function humanize(value: unknown): string {
  const s = String(value ?? '');
  if (LABELS[s]) return LABELS[s];
  const words = s.replace(/[_.]/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
export const toOptions = (values: string[]): Option[] => values.map((value) => ({ value, label: humanize(value) }));

export const COUNTRIES: Option[] = [
  { value: 'IN', label: 'India' }, { value: 'AE', label: 'United Arab Emirates' }, { value: 'AU', label: 'Australia' }, { value: 'BD', label: 'Bangladesh' },
  { value: 'CA', label: 'Canada' }, { value: 'DE', label: 'Germany' }, { value: 'GB', label: 'United Kingdom' }, { value: 'LK', label: 'Sri Lanka' },
  { value: 'NP', label: 'Nepal' }, { value: 'SG', label: 'Singapore' }, { value: 'US', label: 'United States' },
];
export const INDIAN_STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka',
  'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab',
  'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];

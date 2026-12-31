export interface Pagination { page: number; limit: number; total: number; pages: number; }
export interface Page<T> { data: T[]; pagination: Pagination; message?: string; }
export interface Attribute { name: string; value: string; }
export interface Option { value: any; label: string; }

export interface User {
  id: string; firstName: string; lastName: string; email: string; phone?: string;
  roles: string[]; permissions: string[]; avatarUrl?: string; isEmailVerified: boolean;
}
export interface Address {
  _id: string; label: string; recipientName: string; phone: string; alternatePhone?: string; line1: string; line2?: string;
  landmark?: string; city: string; state: string; postalCode: string; country: string; deliveryInstructions?: string; isDefault: boolean;
}
export interface Category { _id: string; name: string; slug: string; imageUrl?: string; children?: Category[]; parent?: string | null; status?: string; }
export interface Brand { _id: string; name: string; slug: string; status?: string; }
export interface Variant {
  _id: string; sku: string; attributes: Attribute[]; price: number; compareAtPrice?: number; imageUrl?: string;
  status: string; availableQuantity: number; inStock: boolean; barcode?: string;
}
export interface Product {
  _id: string; name: string; slug: string; sku: string; shortDescription?: string; description?: string;
  category?: Category; brand?: Brand; images: { url: string; alt?: string; isPrimary?: boolean }[]; attributes: Attribute[];
  price: number; compareAtPrice?: number; hasVariants: boolean; warranty?: string; isReturnable: boolean; returnWindowDays?: number;
  status: string; ratingAverage: number; ratingCount: number; soldCount: number; availableQuantity: number; inStock: boolean;
  discountPercent?: number; variants?: Variant[]; soldBy?: string; seller?: string;
  weightGrams?: number; dimensionsCm?: { length?: number; width?: number; height?: number };
}
export interface StockAlert { _id: string; product: { id: string; name: string; slug: string; imageUrl?: string }; variant: { id: string; attributes: Attribute[] } | null; }
/** How many approved reviews gave each number of stars. */
export interface ReviewSummary { average: number; count: number; stars: Record<string, number>; }
export interface Review { _id: string; reviewerName: string; rating: number; title?: string; comment?: string; images: string[]; createdAt: string; }

export interface CartIssue { code: string; message: string; blocking: boolean; }
export interface CartItem {
  itemId: string;
  product: { id: string; name: string; slug: string; status: string; imageUrl?: string } | null;
  variant: { id: string; sku: string; attributes: Attribute[] } | null;
  quantity: number; unitPrice: number; subtotal: number; promotion?: string; promotionDiscount: number; couponDiscount: number;
  lineTotal: number; availableQuantity: number; issues: CartIssue[];
}
export interface Totals {
  subtotal: number; promotionDiscount: number; couponDiscount: number; tax: number; taxInclusive: boolean; shippingCharge: number; grandTotal: number;
}
export interface ShippingOption { id: string; name: string; description?: string; minDays: number; maxDays: number; codAvailable: boolean; charge: number; }
export interface Cart {
  currency: string; items: CartItem[]; coupon: string | null; couponCode?: string | null; couponError?: string;
  shippingOptions?: ShippingOption[]; shippingMethod?: ShippingOption | null; totals: Totals; canCheckout: boolean;
}
export interface Checkout extends Cart { deliveryAvailable: boolean; codAvailable: boolean; onlineAvailable: boolean; }
export interface WishlistItem {
  itemId: string; product: CartItem['product']; variant: CartItem['variant']; unitPrice: number; availableQuantity: number;
  issues: CartIssue[]; isAvailable: boolean;
}

export interface StatusEvent { status: string; note?: string; location?: string; changedAt?: string; at?: string; }
export interface OrderItem {
  _id: string; product: string; variant?: string; name: string; sku: string; attributes: Attribute[]; imageUrl?: string; unitPrice: number;
  quantity: number; lineTotal: number; isReturnable: boolean; returnWindowDays: number; returnableQuantity: number;
}
export interface Shipment {
  _id: string; shipmentNumber?: string; courier: string; trackingNumber?: string; trackingUrl?: string; status: string;
  events: StatusEvent[]; estimatedDeliveryAt?: string; deliveredAt?: string;
  deliveryPartner?: { _id: string; firstName: string; lastName?: string; phone?: string } | null;
}
export interface Delivery {
  _id: string; shipmentNumber: string; orderNumber: string; status: string; packageCount: number; deliveryAttempts: number; exceptionReason?: string;
  estimatedDeliveryAt?: string; deliveredAt?: string; city: string; currency: string; collect: number;
  /** Left out once the delivery is finished. */
  address?: Address; items?: { name: string; quantity: number }[];
}
/** What anyone may see about a shop. */
export interface ShopFront { seller: string; shopName: string; description?: string; city: string; since: string; }
export interface Shop { _id: string; user: string; shopName: string; description?: string; phone: string; city: string; taxNumber?: string; status: string; decisionNote?: string; createdAt: string; }
export interface Order {
  _id: string; orderNumber: string; user: string; customer: { name: string; email: string; phone?: string }; items: OrderItem[];
  shippingAddress: Address; shippingMethod: { name: string }; estimatedDeliveryAt?: string; currency: string; totals: Totals;
  coupon?: { code: string }; paymentMethod: string; paymentStatus: string; payment?: string; status: string; statusHistory: StatusEvent[];
  customerNote?: string; isGift: boolean; giftMessage?: string; cancelReason?: string; deliveredAt?: string; createdAt: string;
  reservationExpiresAt?: string; shipment?: Shipment | null;
}
export interface Invoice {
  store: { name: string; email?: string; phone?: string; taxNumber?: string };
  orderNumber: string; createdAt: string; customer: Order['customer']; shippingAddress: Address; currency: string; totals: Totals;
  couponCode?: string; paymentMethod: string; paymentStatus: string;
  items: { name: string; sku: string; attributes: Attribute[]; quantity: number; unitPrice: number; discount: number; taxRate: number; taxAmount: number; lineTotal: number; soldBy?: string }[];
}
export interface ReturnRequest {
  _id: string; returnNumber: string; order: any; user: string; type: string; status: string; description?: string; images: string[];
  items: { _id: string; name: string; sku: string; quantity: number; reason: string; refundAmount: number; acceptedQuantity?: number; restockedQuantity?: number; condition?: string }[];
  statusHistory: StatusEvent[]; decisionNote?: string; replacementCourier?: string; replacementTrackingNumber?: string; createdAt: string;
}
export interface Ticket {
  _id: string; ticketNumber: string; subject: string; category: string; priority: string; status: string; order?: string; user: any; assignedTo?: any;
  messages: { _id: string; senderType: string; body: string; isInternal: boolean; attachments: string[]; sentAt: string }[];
  createdAt: string; updatedAt: string;
}

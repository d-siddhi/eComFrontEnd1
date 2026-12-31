export const environment = {
  production: false,
  storeName: 'UrbanCart',
  // The dev server forwards /api and /uploads to the backend (see proxy.conf.json).
  // In production, serve both from the same domain or set full URLs here.
  apiUrl: '/api',
  filesUrl: '',
  currency: 'INR',
  locale: 'en-IN',
  country: 'IN',
  // Keep in step with "Customers can cancel while" in Admin > Settings: customers cannot read that setting.
  cancellableStatuses: ['placed', 'confirmed'],
};

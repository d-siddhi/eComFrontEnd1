# UrbanCart storefront and admin

Angular 14 interface for the store API in `../eComBackEnd`. It covers the customer shop, the seller and delivery areas, and the staff admin area.

## Run it

1. Start the API on port 5000, from `../eComBackEnd`:
   - `npm run dev` uses the database set in its `.env` file.
   - `npm run dev:memory` uses a temporary database with sample products. Everything is lost when it stops.
2. Here, run `npm install` once, then `npm start`.
3. Open http://localhost:4200. Staff sign in on the same page as customers and find the admin area at `/admin`.

To fill a local store with about 115 sample products with photos, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` to an administrator's sign-in and run `node tools/demo-catalogue.js` while the API is running.
The sample names and photos come from dummyjson.com and show real brands: use them for testing only, never in a live shop.
Products without photos show a drawing chosen from their name (`src/app/shared/art.ts`).

The dev server forwards `/api` and `/uploads` to port 5000 (`proxy.conf.json`).

To use the deployed API instead of a local one, run `npm run start:deployed` (`proxy.deployed.conf.json`). Changes you make then go to the deployed store.

## Settings

`src/environments/environment.ts` (development) and `environment.prod.ts` (production) hold the store name, currency, country and API address.
`cancellableStatuses` there must match "Customers can cancel while" in Admin > Settings.

## Test and build

- `npm test` runs the unit tests in Chrome.
- `npm run build` writes the production files to `dist/`. Serve them from the same domain as the API, and send unknown paths to `index.html`. On Vercel, `vercel.json` does both; put the address of the API in it first.

## Where things are

| Folder | Contents |
| --- | --- |
| `src/app/core` | API access, sign-in, cart, route guards, order statuses |
| `src/app/shared` | Reusable components and form fields |
| `src/app/layout` | Shop and account page frames |
| `src/app/features` | One folder per area of the shop, plus `admin` |
| `src/app/features/admin/resources.service.ts` | Columns, filters and forms of the admin lists |
| `src/app/features/admin/pages.ts` | Admin menu and the permission each page needs |
| `src/app/features/seller`, `deliveries`, `sell` | A seller's shop, a delivery partner's list, and the application to become a seller |

## Roles and permissions

The backend decides what each role may do (`config/rbac.js` there) and sends the signed-in person's permissions. Here, `auth.can('orders.view')` shows or hides things and `PermissionGuard` protects pages. This only shapes the screen: the API checks every request again.

| Role | Starts at | Sees |
| --- | --- | --- |
| Super admin | `/admin` | Everything, including administrators, settings and the audit log |
| Admin | `/admin` | Everything except those three |
| Specialist staff | `/admin` | Their own part of the admin area |
| Seller | `/seller` | Their own products, stock and orders |
| Delivery partner | `/deliveries` | Deliveries assigned to them |
| Buyer | `/` | The shop, plus orders, returns and payments |
| User | `/` | The shop, wishlist and cart; becomes a buyer at the first checkout |

Buyers can buy a past order again, and print its invoice at `/orders/:id/invoice` once it is paid. Signed-in people can ask to be told when a product is back in stock. `/products?seller=<user id>` is the public page of one seller.

To add a permission, add it to `config/rbac.js` and to `Permission` in `src/app/core/constants.ts`.

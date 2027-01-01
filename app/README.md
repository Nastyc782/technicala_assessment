# Managely — Unified Management Application

Managely is one responsive web application for appointment booking, inventory, student attendance, personal income/expenses, reports, and account management. The active application is the Next.js project in this folder. The neighboring PHP inventory system remains available as the original source and regression-tested legacy app; its existing inventory records can be imported without deleting its MySQL data.

## Technology choices

- **Next.js 16 App Router, React 19, and TypeScript** provide the UI and API routes in one application, avoiding a separate PHP runtime for day-to-day use.
- **SQLite with `better-sqlite3`** preserves the existing Next.js application's local persistent database and supports constraints and transactions. The unified app is intended for a single server with durable local storage; use a server database before scaling to multiple app instances.
- **Lucide React** supplies interface icons.
- **bcryptjs** verifies legacy PHP password hashes; new passwords use Node's `scrypt`.

The UI follows the supplied assessment direction while using one consistent sidebar and responsive layout for all four modules.

## Features

- **Authentication:** login/logout, 8-hour sessions, `HttpOnly` session cookie, CSRF token validation, password change, and admin/staff authorization.
- **Dashboard:** cross-module totals, stock alerts, recent appointments, and sales.
- **Appointments:** create/edit/cancel/delete, date/time validation, and database-enforced active-slot uniqueness. A cancelled slot can be booked again.
- **Inventory:** SKU-unique products, categories, search/filter, image upload (JPG/PNG/WebP, 2 MB maximum), stock movements, low/out-of-stock alerts, transactional multi-product sales, receipt printing, and performance reports.
- **Attendance:** student CRUD, Present/Absent/Late records, duplicate student/day prevention, and percentages that count Present and Late as attended.
- **Expenses:** income/expense CRUD, category/date filtering, and monthly totals.
- **Reports:** date-range appointment and attendance summaries, income/expense totals, inventory valuation, stock alerts, sales totals, and product performance.
- **User management:** admin-created accounts, role selection, account activation, and protection against disabling the final active administrator.

## Requirements

- Node.js 20.9 or later and npm
- Windows PowerShell or another terminal
- Optional for importing the existing inventory: XAMPP PHP 8.2+, PDO MySQL, and a configured local MySQL database

## Run locally

```powershell
cd app
npm ci
$securePassword = Read-Host 'Initial administrator password' -AsSecureString
$env:INITIAL_ADMIN_PASSWORD = (New-Object System.Net.NetworkCredential('', $securePassword)).Password
npm.cmd run dev
```

Open [http://localhost:3000](http://localhost:3000). After stopping the server, clear the variable with `Remove-Item Env:\INITIAL_ADMIN_PASSWORD`. Existing databases are not reset by this setting.

### Initial administrator

On an empty database, the app creates `demo@quantico.local` as administrator only when `INITIAL_ADMIN_PASSWORD` is set before first startup. It must contain at least 12 characters; no default password is shipped. In PowerShell, enter it securely before starting the app:

```powershell
$securePassword = Read-Host 'Initial administrator password' -AsSecureString
$env:INITIAL_ADMIN_PASSWORD = (New-Object System.Net.NetworkCredential('', $securePassword)).Password
npm.cmd run dev
```

## Database

The persistent SQLite database is `assessment.db` in this project folder. Schema initialization and backward-compatible migrations run from `lib/db.ts`.

Tables include:

- `users`, `sessions`
- `appointments`
- `categories`, `products`
- `sales`, `sale_items`, `stock_movements`
- `students`, `attendance`
- `transactions`

Constraints include unique user emails, SKUs and category names; a partial unique appointment-slot index that excludes cancelled appointments; unique student/date attendance; foreign keys; positive quantities and amounts; and inventory transactions that roll back if any sale line would oversell.

Product images are kept in `storage/product-images`, outside the public directory. Back up this directory with `assessment.db`.

### Import the existing PHP/MySQL inventory

The previous PHP application and MySQL database are left intact. The importer streams the configured PHP records directly into the unified SQLite database; it does not write an export file or delete the source records. It imports accounts and compatible password hashes, categories, products, image files, sales, sale items, and stock movements. It is safe to run again after an interrupted import.

From PowerShell:

```powershell
cd app
& 'C:\xampp\php\php.exe' ..\inventory-management-system\bin\export_unified.php | node scripts\import-php-inventory.mjs
```

Keep the pipeline local: the export stream contains password hashes and product-image bytes. Never redirect it into a committed file or send it to an external service. The source PHP project's own setup and demo account remain documented in `..\inventory-management-system\README.md`.

## API overview

All module APIs require an authenticated session. Mutations require the matching `X-CSRF-Token` header and same-origin request. JSON validation errors use 400, unauthenticated requests 401, authorization failures 403, missing resources 404, and business-rule conflicts 409.

| Endpoint | Methods | Purpose |
|---|---|---|
| `/api/auth/login` | POST | Authenticate |
| `/api/auth/session` | GET | Current user and CSRF token |
| `/api/auth/logout` | POST | End the session |
| `/api/auth/password` | PATCH | Change current user's password |
| `/api/appointments`, `/api/appointments/:id` | GET/POST, PATCH/DELETE | Appointment CRUD/status |
| `/api/products`, `/api/products/:id` | GET/POST, PATCH/DELETE | Product search, CRUD, sale-one compatibility endpoint |
| `/api/products/:id/image` | GET/POST/DELETE | Authenticated product image handling |
| `/api/categories`, `/api/categories/:id` | GET/POST, PATCH/DELETE | Category management (admin) |
| `/api/stock` | GET/POST | Movement ledger and stock changes |
| `/api/sales`, `/api/sales/:id` | GET/POST, GET | Multi-line sales and receipt data |
| `/api/sales/:id/receipt` | GET | Printable HTML receipt |
| `/api/students`, `/api/students/:id` | GET/POST, PATCH/DELETE | Student CRUD |
| `/api/attendance`, `/api/attendance/:id` | GET/POST, PATCH/DELETE | Attendance CRUD |
| `/api/transactions`, `/api/transactions/:id` | GET/POST, PATCH/DELETE | Filtered income/expense CRUD |
| `/api/reports` | GET | Date-range module reports |
| `/api/users`, `/api/users/:id` | GET/POST, PATCH | User management (admin) |

## Tests and checks

Start the app in one terminal, then in another:

```powershell
cd app
npm run lint
npx tsc --noEmit
npm run test:api
npm run build
```

`npm run test:api` exercises authentication/CSRF, appointment slot reuse, SKU/category rules, image validation, stock changes, multi-product sales and oversell rollback, reports, attendance duplicates and percentages, transaction filtering, and role authorization. It creates unique temporary records and removes them after the run. `BASE_URL` can override `http://localhost:3000`.

The legacy PHP inventory regression suite can also be run against its configured MySQL database:

```powershell
cd ..\inventory-management-system
& 'C:\xampp\php\php.exe' tests\integration.php
```

## Production and deployment notes

- Set `APP_DATA_DIR` to an absolute, writable persistent directory in production. The app stores `assessment.db` there and stores uploaded images in its `product-images/` subdirectory. If unset, local development uses the project directory for SQLite and `storage/product-images` for images.
- On Render, attach a persistent disk mounted at `/var/data` and set `APP_DATA_DIR=/var/data`. The disk must be attached to a paid web service; a free ephemeral filesystem does not preserve the database or uploads across restarts/deploys.
- Set `INITIAL_ADMIN_PASSWORD` as a secret before the first production start. It must be at least 12 characters. The initial admin email is `demo@quantico.local`; there is no default password.
- Serve over HTTPS so the session cookie is `Secure`; back up `assessment.db` and `product-images/`.
- SQLite is suitable for a single-instance assessment deployment. A multi-instance deployment needs a shared production database and a reviewed migration.
- Deployment is not complete until the hosted URL has been tested for login, API operations, database persistence and image upload.

## Screenshots

Capture the Dashboard, Appointments, Inventory, Attendance, Expenses, and Reports pages from the running app with demo data. Store only sanitized screenshots in a deployment/documentation repository; do not include credentials, session tokens, or real personal data.

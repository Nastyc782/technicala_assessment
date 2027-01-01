# Unified Management System

A responsive full-stack management application that brings together appointment booking, inventory management, student attendance, and personal income/expense tracking.

**Repository:** https://github.com/Nastyc782/technicala_assessment

> The main runnable application is the Next.js project in `app/`. The `inventory-management-system/` folder contains a separate PHP 8.2/MySQL inventory application, including its own setup guide and integration tests.

## Modules

| Module | Main capabilities |
|---|---|
| Dashboard | Cross-module summaries, recent activity, stock alerts and key totals |
| Appointments | Create, view, update and cancel appointments; validate dates and prevent duplicate active time slots |
| Inventory | Manage products and categories, search stock, record stock movements, process sales, print receipts and view reports |
| Student attendance | Manage student records and record Present, Absent or Late attendance; prevent duplicate daily records |
| Income and expenses | Record and manage income/expense transactions, filter by category/date and review totals |
| User administration | Manage accounts and roles; restrict administrative actions |

## Technology

### Main application (`app/`)

- Next.js 16 App Router
- React 19 and TypeScript
- SQLite with `better-sqlite3`
- `bcryptjs` for legacy password-hash compatibility; new passwords use Node.js `scrypt`
- Lucide React icons and Recharts

### Separate PHP inventory application (`inventory-management-system/`)

- PHP 8.2+, PDO and MySQL/MariaDB
- Apache/XAMPP
- HTML, CSS, JavaScript and Bootstrap 5

## Repository structure

```text
technicala_assessment/
├── app/                              # Main Next.js application
│   ├── app/api/                      # Backend API route handlers
│   ├── lib/                          # Authentication, database and domain logic
│   ├── scripts/                      # API integration tests and PHP inventory importer
│   ├── package.json
│   └── README.md                     # Detailed setup, schema, API and test guide
├── inventory-management-system/      # Separate PHP/MySQL inventory application
│   ├── config/                       # Example database configuration
│   ├── database/schema.sql           # MySQL schema
│   ├── public/api/                   # PHP API endpoints
│   ├── src/                          # Application, services, views and core logic
│   ├── tests/                        # PHP integration tests
│   └── README.md                     # PHP setup, database and API guide
└── README.md
```

## Run the main application locally

### Requirements

- Node.js 20.9 or later
- npm

### Install and start

Open a terminal:

```bash
cd app
npm ci
```

Set an initial administrator password before the first start on a new database. In Windows PowerShell:

```powershell
$securePassword = Read-Host 'Initial administrator password' -AsSecureString
$env:INITIAL_ADMIN_PASSWORD = (New-Object System.Net.NetworkCredential('', $securePassword)).Password
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The initial administrator account is `demo@quantico.local`; the password is the one you set in `INITIAL_ADMIN_PASSWORD`. The password must be at least 12 characters. No default password is included in the repository.

After stopping the server, clear the environment variable:

```powershell
Remove-Item Env:\INITIAL_ADMIN_PASSWORD
```

For complete setup instructions, database details, migration/import instructions and test commands, see [app/README.md](app/README.md).

## Database overview

The main Next.js application initializes and migrates its SQLite database from `app/lib/db.ts`. Its main tables are:

- `users` and `sessions` — accounts, roles and login sessions
- `appointments` — appointment records and booking status
- `categories` and `products` — inventory catalogue and current stock
- `sales` and `sale_items` — sale headers and individual sale lines
- `stock_movements` — auditable stock changes
- `students` and `attendance` — student records and daily attendance
- `transactions` — income and expense records

The schema uses primary/foreign keys, unique constraints and validation rules to protect data integrity. Sale processing uses database transactions so stock deductions and sale records succeed or roll back together. See [app/README.md](app/README.md) for the detailed schema and constraints.

The separate PHP inventory application's MySQL schema is in [inventory-management-system/database/schema.sql](inventory-management-system/database/schema.sql).

## API overview

The main application's API handlers are under `app/app/api/`. The principal route groups are:

| Route | Purpose |
|---|---|
| `/api/auth/login`, `/api/auth/session`, `/api/auth/logout`, `/api/auth/password` | Authentication, session information and password changes |
| `/api/appointments` | Appointment management |
| `/api/products`, `/api/products/:id/image` | Product management and product images |
| `/api/categories` | Inventory categories |
| `/api/stock` | Stock movement records |
| `/api/sales`, `/api/sales/:id/receipt` | Sales and printable receipts |
| `/api/students` | Student management |
| `/api/attendance` | Attendance records |
| `/api/transactions` | Income and expense records |
| `/api/reports` | Reports and summaries |
| `/api/users` | Administrative user management |

Authenticated sessions are required for module APIs. Mutating requests require CSRF protection. The detailed endpoint methods, permissions and response behavior are documented in [app/README.md](app/README.md).

## Tests and quality checks

From the `app/` directory:

```bash
npm run lint
npx tsc --noEmit
npm run test:api
npm run build
```

The API integration test covers authentication and CSRF, appointment slot conflicts, inventory rules, stock changes, sales and rollback behavior, attendance validation, transaction filtering, reports and authorization.

The PHP inventory application has a separate integration test:

```bash
php tests/integration.php
```

See [inventory-management-system/README.md](inventory-management-system/README.md) for its XAMPP/MySQL setup and test requirements.

## Deployment notes

**A public GitHub repository is available, but a live hosted application URL has not yet been configured.** Do not treat the repository URL as a working application URL.

The main application uses SQLite and stores uploaded product images on local disk. A production host must provide persistent storage for both the database file and image directory, or the application must be migrated to a managed database and persistent object storage. A standard ephemeral serverless filesystem is not sufficient for reliable persistence. Use HTTPS, configure a strong initial administrator password, and back up the database and uploaded files.

## Demonstration preparation

Be ready to demonstrate and explain:

1. Signing in and the difference between administrator and staff permissions.
2. Creating and validating an appointment, including prevention of duplicate active slots.
3. Creating a product, recording stock-in/out, processing a sale and checking the stock movement history.
4. Registering a student and recording attendance, including duplicate-day validation.
5. Recording income and expenses and reviewing filtered totals.
6. The database relationships, API request flow, validation, error handling and transaction/rollback logic.

Use test/demo data during the demonstration. Never expose passwords, session tokens, private database configuration or real personal information.

## Important security notes

- Do not commit `.env` files, local database configuration, production credentials, session data or real uploaded files.
- Set a strong administrator password before first initialization.
- Deploy behind HTTPS and preserve the database and uploaded-image storage.
- Review the detailed application README files before deploying either application.

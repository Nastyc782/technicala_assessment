# Quantico Inventory Management

A PHP 8.2 and MySQL inventory application for a small business. The dashboard follows the visual direction of the assessment's inventory example (summary cards, category stock view, product table and stock-state labels) while adding real authentication, auditable stock changes and transactional checkout.

## Features

- Session login/logout, password hashing, CSRF tokens, role permissions and user activation.
- Product and category create/edit/archive, SKU uniqueness, search and category filtering.
- Validated product-image upload (JPG, PNG or WebP, 2 MB maximum); image files are stored outside the public directory and served through an authenticated endpoint.
- Stock-in, stock-out and signed adjustments with before/after movement history.
- Multi-product sales with receipt pages, date history and atomic stock deduction.
- InnoDB row locks and a transaction ensure a sale cannot oversell even when concurrent requests target the same product.
- Dashboard stats, low/out-of-stock alerts, inventory/sales/performance reports and CSV export.
- Responsive interface using HTML, CSS, JavaScript and Bootstrap 5.

## Technology

- PHP 8.2+, PDO and MySQL/MariaDB
- Apache through XAMPP
- Bootstrap 5.3 (CDN) with local responsive styles and JavaScript
- No application framework or runtime package manager required

## Requirements

- XAMPP with PHP 8.2+, `pdo_mysql`, `fileinfo` and `mbstring` enabled
- MySQL/MariaDB using InnoDB
- Apache `mod_rewrite` enabled and `.htaccess` allowed for the project directory

On this development machine, PHP is available at `C:\xampp\php\php.exe` (PHP 8.2.12); it is not added to the Windows `PATH`.

## Installation on XAMPP

1. Put or clone this project under `C:\xampp\htdocs\inventory-management-system`. Start Apache and MySQL in the XAMPP Control Panel.
2. Open phpMyAdmin, select **Import**, and import `database/schema.sql`. It creates the `inventory_management` database and normalized tables.
3. Create a dedicated MySQL account in phpMyAdmin or the MySQL console; do not connect the web app as MySQL `root`:

   ```sql
   CREATE USER 'inventory_app'@'localhost' IDENTIFIED BY 'replace-with-a-long-random-password';
   GRANT SELECT, INSERT, UPDATE, DELETE ON inventory_management.* TO 'inventory_app'@'localhost';
   ```

4. Copy `config/database.example.php` to `config/database.local.php` and enter your local host, database name, app username and password. `database.local.php` is ignored by Git.
5. Set the first administrator password securely, then seed the administrator and eight assessment sample products. The password must be at least 12 characters. The seeder does not print it and will not reset an existing account's password:

   ```powershell
   cd C:\xampp\htdocs\inventory-management-system
   $securePassword = Read-Host 'Initial administrator password' -AsSecureString
   $env:INITIAL_ADMIN_PASSWORD = (New-Object System.Net.NetworkCredential('', $securePassword)).Password
   C:\xampp\php\php.exe bin\seed_demo.php
   Remove-Item Env:\INITIAL_ADMIN_PASSWORD
   ```
6. Visit [http://localhost/inventory-management-system/](http://localhost/inventory-management-system/).

The project rewrites requests to `public/`; source, SQL, config and uploads stay outside the served document directory. For deployment, configure Apache's `DocumentRoot` directly to the project's `public` directory, use HTTPS and a separate production database account.

## Initial administrator

The seed script creates `demo@quantico.local` as administrator only if that account does not already exist. Set `INITIAL_ADMIN_PASSWORD` securely before the first seed; it requires at least 12 characters. No default password is stored in this source or printed by the seeder. The login form does not prefill credentials.

## Assessment sample products

The seed script adds the products and categories shown in the assessment's inventory prototype: Nike ZoomX, Adidas Adizero Pro, Nike Air Zoom Pegasus 40, Adidas Barricade Tennis, NikeCourt Air Zoom Vapor, Nike Zoom Vomero 5, Nike Mercurial Superfly 10 Academy TF and Nike Dunk Low Retro Redwood. The visible stock, threshold and selling-price figures are used as sample data. The seed can be run repeatedly without duplicating products.

## Run and test

Start Apache/MySQL, then open the local URL above. Run the integration tests from PowerShell:

```powershell
cd C:\xampp\htdocs\inventory-management-system
C:\xampp\php\php.exe tests\integration.php
```

The automated integration test creates temporary QA records, checks product/category constraints, stock ledger behavior, exact sale totals, oversell rejection, reports and authorization, then removes the test records. It uses the configured demo database; take a backup first if it contains data you need.

### Manual smoke-test checklist

1. Sign in with the demo account; sign out and verify the dashboard redirects to login.
2. Add a category and product; attempt to reuse a SKU and confirm it is rejected.
3. Edit product prices/details and verify stock can only be changed on the Stock movements page.
4. Upload a valid image, then try a non-image or an image larger than 2 MB.
5. Record stock-in, stock-out and adjustment operations; check before/after counts in the movement ledger.
6. Try to make stock negative and confirm the operation is rejected without changing the product.
7. Record a sale with multiple products; verify the receipt total and reduced stock.
8. Submit a sale quantity above stock and confirm no sale or movement is written.
9. Check low-stock and out-of-stock labels, dashboard totals and report filters.
10. Archive a zero-stock product and verify its sales/movement history remains; attempt to archive a product with stock.
11. Create a Clerk account and verify stock, category, user and report pages are denied for that role.
12. Check category edits and safe archive behavior when active products use a category.
13. Export each report to CSV and confirm filters are reflected in the exported rows.
14. Check login, tables, sale form, navigation and receipt at desktop and mobile widths.

## Screenshots

Capture the dashboard and inventory pages after seeding the demo database and save them in `docs/screenshots/`. This keeps screenshots generated from the running app rather than mockups. The design is based on the inventory UI shown on page 2 of the supplied assessment.

## Database design

`database/schema.sql` creates:

- `users`: unique emails, password hashes, role and active status.
- `categories`: unique category names.
- `products`: unique SKU, category, decimal purchase/selling price, current stock, minimum stock and optional image filename.
- `sales`: immutable sale header with cashier and total.
- `sale_items`: product/quantity/price snapshots for each sale line.
- `stock_movements`: append-only audit entries with signed quantity delta, before/after quantities, actor and optional sale reference.

Foreign keys preserve history; categories with active products and products with non-zero stock cannot be archived. Sale/product references are restrictive so receipts and movement history remain available.

## API endpoints

All API endpoints use the authenticated PHP session. Mutating requests require JSON and the session CSRF token in `X-CSRF-Token`.

| Method | Endpoint | Permission | Purpose |
|---|---|---|---|
| GET | `/api/products.php?q=&category=` | Clerk+ | Search and list active products |
| POST/PUT/DELETE | `/api/products.php` (`id` for PUT/DELETE) | Manager+ | Create/update/archive product |
| GET/POST/PUT/DELETE | `/api/categories.php` | Manager+ | List/create/update/archive categories |
| GET/POST | `/api/stock.php` | Manager+ | Read movement history / record stock movement |
| GET/POST | `/api/sales.php` | Clerk+ | List sales / create a multi-item sale and return receipt |

JSON errors use 4xx responses for invalid or unauthorized requests. A server-side failure returns a generic error; details go to `storage/logs/app.log`.

## Roles

- **Administrator:** dashboard, inventory, categories, stock, sales, reports and users.
- **Manager:** inventory, categories, stock, sales and reports.
- **Clerk:** dashboard, product read access and sales.

## Repository

This folder is the PHP/MySQL project. The earlier Next.js prototype is in the neighboring `app/` folder and is not required to run this inventory application. No database credentials or local uploaded images should be committed.

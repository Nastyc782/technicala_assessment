<?php
declare(strict_types=1);

namespace Inventory;

use DomainException;
use Inventory\Core\Auth;
use Inventory\Core\Database;
use Inventory\Core\Flash;
use Inventory\Core\ForbiddenException;
use Inventory\Core\Security;
use Inventory\Services\DashboardService;
use Inventory\Services\InventoryService;
use Inventory\Services\ReportService;
use Inventory\Services\SalesService;
use Inventory\Services\UserService;
use PDO;
use Throwable;

final class App
{
    private PDO $db;
    private InventoryService $inventory;
    private SalesService $sales;
    private DashboardService $dashboard;
    private ReportService $reports;
    private UserService $users;

    public function __construct()
    {
        $this->db = Database::connection();
        $this->inventory = new InventoryService($this->db);
        $this->sales = new SalesService($this->db);
        $this->dashboard = new DashboardService($this->db);
        $this->reports = new ReportService($this->db);
        $this->users = new UserService($this->db);
    }

    public function handle(): void
    {
        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            $this->handleAction();
            return;
        }

        $page = (string)($_GET['page'] ?? 'dashboard');
        if ($page === 'login') {
            if (Auth::user()) {
                Security::redirect('?page=dashboard');
            }
            $this->render('login', []);
            return;
        }

        $ability = $this->pageAbility($page);
        Auth::requireAbility($ability);
        $data = match ($page) {
            'dashboard' => ['summary' => $this->dashboard->summary()],
            'products' => [
                'products' => $this->inventory->products(
                    trim((string)($_GET['q'] ?? '')),
                    filter_var($_GET['category'] ?? null, FILTER_VALIDATE_INT) ?: null,
                    ($_GET['archived'] ?? '') === '1'
                ),
                'categories' => $this->inventory->categories(),
                'search' => trim((string)($_GET['q'] ?? '')),
                'categoryId' => (int)($_GET['category'] ?? 0),
                'includeArchived' => ($_GET['archived'] ?? '') === '1',
            ],
            'product-form' => $this->productFormData(),
            'categories' => ['categories' => $this->inventory->categories(true)],
            'stock' => [
                'products' => $this->inventory->products(),
                'movements' => $this->inventory->movements(),
            ],
            'sales', 'sale-new', 'receipt' => $this->salesPageData($page),
            'reports' => $this->reportPageData(),
            'users' => ['users' => $this->users->all()],
            default => throw new DomainException('Page not found.'),
        };
        $this->render($page, $data);
    }

    private function handleAction(): void
    {
        $action = (string)($_POST['action'] ?? '');
        $target = $this->safeReturnPage((string)($_POST['return_page'] ?? 'dashboard'));
        try {
            if (!Security::verifyCsrf($_POST['csrf_token'] ?? null)) {
                http_response_code(419);
                throw new DomainException('Your form session expired. Reload the page and try again.');
            }
            switch ($action) {
                case 'login':
                    if (Auth::attempt((string)($_POST['email'] ?? ''), (string)($_POST['password'] ?? ''))) {
                        Flash::add('success', 'Welcome back.');
                        Security::redirect('?page=dashboard');
                    }
                    throw new DomainException('Email or password is incorrect.');
                case 'logout':
                    Auth::requireLogin();
                    Auth::logout();
                    Security::redirect('?page=login');
                case 'product-save':
                    Auth::requireAbility('products.write');
                    $id = filter_var($_POST['id'] ?? null, FILTER_VALIDATE_INT) ?: null;
                    $imagePath = $this->storeUpload();
                    try {
                        $this->inventory->saveProduct($_POST, (int)Auth::user()['id'], $id, $imagePath);
                    } catch (Throwable $error) {
                        if ($imagePath !== null) {
                            @unlink(APP_ROOT . '/storage/uploads/products/' . $imagePath);
                        }
                        throw $error;
                    }
                    Flash::add('success', $id ? 'Product details updated.' : 'Product created.');
                    Security::redirect('?page=products');
                case 'product-archive':
                    Auth::requireAbility('products.write');
                    $this->inventory->archiveProduct($this->requiredId('id'));
                    Flash::add('success', 'Product archived. Sales and stock history were preserved.');
                    Security::redirect('?page=products&archived=1');
                case 'category-save':
                    Auth::requireAbility('categories');
                    $id = filter_var($_POST['id'] ?? null, FILTER_VALIDATE_INT) ?: null;
                    $this->inventory->saveCategory($_POST, $id);
                    Flash::add('success', $id ? 'Category updated.' : 'Category created.');
                    Security::redirect('?page=categories');
                case 'category-archive':
                    Auth::requireAbility('categories');
                    $this->inventory->archiveCategory($this->requiredId('id'));
                    Flash::add('success', 'Category archived.');
                    Security::redirect('?page=categories');
                case 'stock-movement':
                    Auth::requireAbility('stock');
                    $quantity = filter_var($_POST['quantity'] ?? null, FILTER_VALIDATE_INT);
                    if ($quantity === false) {
                        throw new DomainException('Quantity must be a whole number.');
                    }
                    $this->inventory->recordMovement(
                        $this->requiredId('product_id'),
                        (int)Auth::user()['id'],
                        (string)($_POST['movement_type'] ?? ''),
                        $quantity,
                        trim((string)($_POST['notes'] ?? ''))
                    );
                    Flash::add('success', 'Stock movement recorded.');
                    Security::redirect('?page=stock');
                case 'sale-create':
                    Auth::requireAbility('sales');
                    $saleId = $this->sales->create($_POST['items'] ?? [], (int)Auth::user()['id']);
                    Security::redirect('?page=receipt&id=' . $saleId);
                case 'user-create':
                    Auth::requireAbility('users');
                    $this->users->save($_POST);
                    Flash::add('success', 'User account created.');
                    Security::redirect('?page=users');
                case 'user-update':
                    Auth::requireAbility('users');
                    $this->users->update(
                        $this->requiredId('id'),
                        $_POST,
                        (int)Auth::user()['id']
                    );
                    Flash::add('success', 'User account updated.');
                    Security::redirect('?page=users');
                case 'user-toggle':
                    Auth::requireAbility('users');
                    $active = ($_POST['active'] ?? '') === '1';
                    $this->users->setActive(
                        $this->requiredId('id'),
                        $active,
                        (int)Auth::user()['id']
                    );
                    Flash::add('success', $active ? 'User account activated.' : 'User account deactivated.');
                    Security::redirect('?page=users');
                default:
                    throw new DomainException('Unknown form action.');
            }
        } catch (ForbiddenException $error) {
            Flash::add('danger', $error->getMessage());
        } catch (DomainException $error) {
            Flash::add('danger', $error->getMessage());
        } catch (Throwable $error) {
            $this->logError($error);
            Flash::add('danger', 'The request could not be completed. Check the application log and try again.');
        }
        Security::redirect('?page=' . rawurlencode($target));
    }

    private function productFormData(): array
    {
        $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT);
        $product = $id ? $this->inventory->product($id) : null;
        if ($id && (!$product || !(bool)$product['is_active'])) {
            throw new DomainException('Product not found.');
        }
        return [
            'product' => $product,
            'categories' => $this->inventory->categories(),
        ];
    }

    private function salesPageData(string $page): array
    {
        if ($page === 'sale-new') {
            return ['products' => $this->inventory->products()];
        }
        if ($page === 'receipt') {
            $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT);
            $sale = $id ? $this->sales->receipt($id) : null;
            if (!$sale) {
                throw new DomainException('Receipt not found.');
            }
            return ['sale' => $sale];
        }
        return [
            'sales' => $this->salesForPage(),
            'from' => $this->validDate((string)($_GET['from'] ?? '')),
            'to' => $this->validDate((string)($_GET['to'] ?? '')),
        ];
    }

    private function salesForPage(): array
    {
        $from = $this->validDate((string)($_GET['from'] ?? ''));
        $to = $this->validDate((string)($_GET['to'] ?? ''));
        if ($from !== '' && $to !== '' && $from > $to) {
            throw new DomainException('Start date must be on or before end date.');
        }
        return $this->sales->list($from, $to);
    }

    private function reportPageData(): array
    {
        $from = $this->validDate((string)($_GET['from'] ?? date('Y-m-01')));
        $to = $this->validDate((string)($_GET['to'] ?? date('Y-m-d')));
        if ($from > $to) {
            throw new DomainException('Start date must be on or before end date.');
        }
        $mode = (string)($_GET['mode'] ?? 'inventory');
        if (!in_array($mode, ['inventory', 'low', 'out', 'sales', 'performance'], true)) {
            $mode = 'inventory';
        }
        $rows = match ($mode) {
            'sales' => $this->reports->sales($from, $to),
            'performance' => $this->reports->performance($from, $to),
            default => $this->reports->inventory($mode === 'inventory' ? 'all' : $mode),
        };
        if (($_GET['export'] ?? '') === 'csv') {
            $this->exportCsv($mode, $rows);
        }
        return compact('from', 'to', 'mode', 'rows');
    }

    private function pageAbility(string $page): string
    {
        return match ($page) {
            'products' => 'products',
            'product-form' => 'products.write',
            'categories' => 'categories',
            'stock' => 'stock',
            'sales', 'sale-new', 'receipt' => 'sales',
            'reports' => 'reports',
            'users' => 'users',
            'dashboard' => 'dashboard',
            default => throw new DomainException('Page not found.'),
        };
    }

    private function render(string $page, array $data): void
    {
        $viewFile = APP_ROOT . '/src/Views/' . $page . '.php';
        if (!is_file($viewFile)) {
            throw new DomainException('Page not found.');
        }
        extract($data, EXTR_SKIP);
        if ($page === 'login') {
            require $viewFile;
            return;
        }
        require APP_ROOT . '/src/Views/layout.php';
    }

    private function storeUpload(): ?string
    {
        $file = $_FILES['product_image'] ?? null;
        if (!$file || ($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
            return null;
        }
        if (($file['error'] ?? UPLOAD_ERR_OK) !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
            throw new DomainException('The product image upload failed.');
        }
        $config = require APP_ROOT . '/config/app.php';
        if ((int)$file['size'] < 1 || (int)$file['size'] > $config['max_upload_bytes']) {
            throw new DomainException('Product images must be smaller than 2 MB.');
        }
        $image = getimagesize($file['tmp_name']);
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
        $extensions = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
        if (!$image || !isset($extensions[$mime])) {
            throw new DomainException('Use a valid JPG, PNG or WebP image.');
        }
        if (!is_dir($config['upload_directory']) && !mkdir($config['upload_directory'], 0750, true) && !is_dir($config['upload_directory'])) {
            throw new \RuntimeException('Product image storage could not be initialized.');
        }
        $filename = bin2hex(random_bytes(16)) . '.' . $extensions[$mime];
        if (!move_uploaded_file($file['tmp_name'], $config['upload_directory'] . '/' . $filename)) {
            throw new \RuntimeException('Product image could not be stored.');
        }
        return $filename;
    }

    private function validDate(string $date): string
    {
        if ($date === '') {
            return '';
        }
        $parsed = \DateTimeImmutable::createFromFormat('!Y-m-d', $date);
        if (!$parsed || $parsed->format('Y-m-d') !== $date) {
            throw new DomainException('Enter a valid date in YYYY-MM-DD format.');
        }
        return $date;
    }

    private function exportCsv(string $mode, array $rows): never
    {
        $columns = match ($mode) {
            'sales' => ['sale_number', 'created_at', 'cashier_name', 'line_count', 'units', 'total_amount'],
            'performance' => ['name', 'sku', 'units_sold', 'revenue'],
            default => ['sku', 'name', 'category', 'purchase_price', 'selling_price', 'quantity', 'min_stock', 'stock_value'],
        };
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="inventory-' . $mode . '-' . date('Ymd') . '.csv"');
        header('X-Content-Type-Options: nosniff');
        $output = fopen('php://output', 'wb');
        fputcsv($output, $columns);
        foreach ($rows as $row) {
            $values = [];
            foreach ($columns as $column) {
                $value = (string)($row[$column] ?? '');
                if ($value !== '' && preg_match('/^[\s]*[=+\-@]/', $value)) {
                    $value = "'" . $value;
                }
                $values[] = $value;
            }
            fputcsv($output, $values);
        }
        fclose($output);
        exit;
    }

    private function requiredId(string $field): int
    {
        $id = filter_var($_POST[$field] ?? null, FILTER_VALIDATE_INT);
        if (!$id || $id < 1) {
            throw new DomainException('A valid record ID is required.');
        }
        return $id;
    }

    private function safeReturnPage(string $page): string
    {
        return in_array($page, ['dashboard', 'products', 'product-form', 'categories', 'stock', 'sales', 'sale-new', 'users'], true)
            ? $page
            : 'dashboard';
    }

    private function logError(Throwable $error): void
    {
        $path = APP_ROOT . '/storage/logs/app.log';
        error_log(sprintf("[%s] %s: %s in %s:%d\n", date(DATE_ATOM), $error::class, $error->getMessage(), $error->getFile(), $error->getLine()), 3, $path);
    }
}

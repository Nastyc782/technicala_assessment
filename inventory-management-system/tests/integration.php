<?php
declare(strict_types=1);

use Inventory\Core\Auth;
use Inventory\Core\Database;
use Inventory\Core\ForbiddenException;
use Inventory\Services\DashboardService;
use Inventory\Services\InventoryService;
use Inventory\Services\ReportService;
use Inventory\Services\SalesService;
use Inventory\Services\UserService;

require dirname(__DIR__) . '/src/bootstrap.php';
ob_start();

function check(bool $condition, string $message): void
{
    if (!$condition) {
        throw new RuntimeException('FAIL: ' . $message);
    }
    echo "PASS: {$message}\n";
}

function expectDomainException(callable $operation, string $message): void
{
    try {
        $operation();
    } catch (DomainException) {
        echo "PASS: {$message}\n";
        return;
    }
    throw new RuntimeException('FAIL: ' . $message);
}

$db = Database::connection();
$adminQuery = $db->prepare('SELECT id FROM users WHERE email = ? AND is_active = 1');
$adminQuery->execute(['demo@quantico.local']);
$adminId = (int)$adminQuery->fetchColumn();
if (!$adminId) {
    throw new RuntimeException('Run bin/seed_demo.php before the integration tests.');
}
$categoryName = 'QA-' . strtoupper(bin2hex(random_bytes(4)));
$sku = 'QA-' . strtoupper(bin2hex(random_bytes(5)));
$testEmail = 'qa-' . strtolower(bin2hex(random_bytes(4))) . '@quantico.local';
$categoryId = null;
$productId = null;
$emptyProductId = null;
$saleId = null;
$testUserId = null;
$testAdminId = null;
$inventory = new InventoryService($db);
$sales = new SalesService($db);
$users = new UserService($db);
$reportService = new ReportService($db);
$testPassword = bin2hex(random_bytes(32));
$backupPassword = bin2hex(random_bytes(32));

try {
    $inventory->saveCategory(['name' => $categoryName, 'description' => 'Temporary automated test category']);
    $categoryQuery = $db->prepare('SELECT id, description FROM categories WHERE name = ?');
    $categoryQuery->execute([$categoryName]);
    $categoryId = (int)$categoryQuery->fetchColumn();
    check($categoryId > 0, 'Create category');
    $inventory->saveCategory(['name' => $categoryName, 'description' => 'Updated test category'], $categoryId);
    $categoryQuery->execute([$categoryName]);
    $categoryRecord = $categoryQuery->fetch(PDO::FETCH_ASSOC);
    check($categoryRecord['description'] === 'Updated test category', 'Edit category information');
    expectDomainException(
        fn() => $inventory->saveCategory(['name' => $categoryName, 'description' => 'Duplicate']),
        'Reject duplicate category name'
    );

    $productId = $inventory->saveProduct([
        'sku' => $sku, 'name' => 'QA Demo Trainer', 'category_id' => $categoryId,
        'purchase_price' => '10.00', 'selling_price' => '20.00',
        'quantity' => '5', 'min_stock' => '2', 'description' => 'Integration fixture',
    ], $adminId);
    check((int)$inventory->product($productId)['quantity'] === 5, 'Create product with opening stock');
    check((int)$db->query("SELECT COUNT(*) FROM stock_movements WHERE product_id = {$productId}")->fetchColumn() === 1, 'Opening stock creates an audit movement');

    expectDomainException(fn() => $inventory->saveProduct([
        'sku' => $sku, 'name' => 'Duplicate SKU', 'category_id' => $categoryId,
        'purchase_price' => '1.00', 'selling_price' => '2.00', 'quantity' => '0', 'min_stock' => '1',
    ], $adminId), 'Reject duplicate SKU');
    expectDomainException(fn() => $inventory->saveProduct([
        'sku' => 'BAD SKU', 'name' => 'Invalid', 'category_id' => $categoryId,
        'purchase_price' => '-1', 'selling_price' => '2.00', 'quantity' => '0', 'min_stock' => '1',
    ], $adminId), 'Reject invalid product values');

    $inventory->saveProduct([
        'sku' => $sku, 'name' => 'QA Demo Trainer Edited', 'category_id' => $categoryId,
        'purchase_price' => '10.00', 'selling_price' => '21.25', 'min_stock' => '7',
    ], $adminId, $productId);
    check($inventory->product($productId)['name'] === 'QA Demo Trainer Edited', 'Edit product information');

    expectDomainException(fn() => $inventory->archiveProduct($productId), 'Prevent archiving a product that still has stock');
    $inventory->recordMovement($productId, $adminId, 'stock_in', 3, 'QA goods received');
    check((int)$inventory->product($productId)['quantity'] === 8, 'Stock-in updates available quantity');
    expectDomainException(fn() => $inventory->recordMovement($productId, $adminId, 'stock_out', 9, 'QA overshoot'), 'Prevent stock-out below zero');
    expectDomainException(fn() => $inventory->recordMovement($productId, $adminId, 'stock_in', -1, 'QA invalid direction'), 'Reject negative stock-in quantity');

    $saleId = $sales->create([
        ['product_id' => $productId, 'quantity' => 1],
        ['product_id' => $productId, 'quantity' => 1],
    ], $adminId);
    $receipt = $sales->receipt($saleId);
    check($receipt !== null && $receipt['total_amount'] === '42.50', 'Record multi-line sale and calculate exact total');
    check(count($receipt['items']) === 1 && (int)$receipt['items'][0]['quantity'] === 2, 'Combine duplicate product lines');
    check((int)$inventory->product($productId)['quantity'] === 6, 'Sale automatically deducts stock');

    expectDomainException(fn() => $sales->create([['product_id' => $productId, 'quantity' => 7]], $adminId), 'Reject sale exceeding available stock');
    check((int)$inventory->product($productId)['quantity'] === 6, 'Rejected sale leaves stock unchanged');
    check((int)$db->query("SELECT COUNT(*) FROM sales WHERE id = {$saleId}")->fetchColumn() === 1, 'Sale record remains committed once');

    $productReport = $reportService->inventory('all');
    $testRow = array_values(array_filter($productReport, static fn(array $row): bool => $row['sku'] === $sku))[0] ?? null;
    check($testRow !== null && (string)$testRow['stock_value'] === '60.00', 'Calculate inventory value from current stock and purchase cost');
    $performance = $reportService->performance(date('Y-m-01'), date('Y-m-d'));
    check((float)($performance[0]['revenue'] ?? 0) >= 42.5, 'Include sale in date-based product performance report');
    $dashboard = (new DashboardService($db))->summary();
    check((int)$dashboard['low_stock'] >= 1 && (int)$dashboard['out_of_stock'] >= 2, 'Show low-stock and out-of-stock summary counts');

    $emptyProductId = $inventory->saveProduct([
        'sku' => $sku . '-ZERO', 'name' => 'QA Empty Product', 'category_id' => $categoryId,
        'purchase_price' => '1.00', 'selling_price' => '2.00', 'quantity' => '0', 'min_stock' => '3',
    ], $adminId);
    check((int)$inventory->product($emptyProductId)['quantity'] === 0, 'Create out-of-stock product');
    expectDomainException(fn() => $sales->create([['product_id' => $emptyProductId, 'quantity' => 1]], $adminId), 'Reject sale of out-of-stock item');

    $inventory->archiveProduct($emptyProductId);
    check(!(bool)$inventory->product($emptyProductId)['is_active'], 'Archive an out-of-stock product');
    $inventory->recordMovement($productId, $adminId, 'stock_out', 6, 'QA closeout');
    $inventory->archiveProduct($productId);
    check(!(bool)$inventory->product($productId)['is_active'], 'Archive zero-stock product without deleting history');
    $inventory->archiveCategory($categoryId);
    check((int)$db->query("SELECT is_active FROM categories WHERE id = {$categoryId}")->fetchColumn() === 0, 'Archive category after active products are removed');
    check($sales->receipt($saleId) !== null, 'Preserve receipt after product archive');

    $users->save([
        'name' => 'QA Clerk', 'email' => $testEmail,
        'password' => $testPassword, 'role' => 'clerk',
    ]);
    $staffQuery = $db->prepare('SELECT id FROM users WHERE email = ?');
    $staffQuery->execute([$testEmail]);
    $testUserId = (int)$staffQuery->fetchColumn();
    $_SESSION['user'] = ['id' => $testUserId];
    check(Auth::user()['role'] === 'clerk' && Auth::can('sales') && !Auth::can('stock'), 'Enforce least-privilege role permissions');
    check(!Auth::can('products.write') && !Auth::can('categories'), 'Restrict catalog edits from Clerk role');
    try {
        Auth::requireAbility('stock');
        throw new RuntimeException('FAIL: Clerk must not access stock management.');
    } catch (ForbiddenException) {
        echo "PASS: Block unauthorized stock access\n";
    }
    Auth::logout();
    check(Auth::attempt($testEmail, $testPassword), 'Authenticate temporary QA user with hashed password');
    Auth::logout();
    check(!Auth::attempt($testEmail, bin2hex(random_bytes(32))), 'Reject invalid password');

    $users->save([
        'name' => 'QA Backup Administrator', 'email' => 'backup-' . strtolower(bin2hex(random_bytes(4))) . '@quantico.local',
        'password' => $backupPassword, 'role' => 'admin',
    ]);
    $backupEmail = $db->query("SELECT email FROM users WHERE name = 'QA Backup Administrator' ORDER BY id DESC LIMIT 1")->fetchColumn();
    $backupQuery = $db->prepare('SELECT id FROM users WHERE email = ?');
    $backupQuery->execute([$backupEmail]);
    $testAdminId = (int)$backupQuery->fetchColumn();
    $users->setActive($adminId, false, $testUserId);
    expectDomainException(fn() => $users->setActive($testAdminId, false, $testUserId), 'Keep at least one active administrator');
    $users->setActive($adminId, true, $testUserId);
} finally {
    if ($productId || $emptyProductId) {
        $ids = array_values(array_filter([$productId, $emptyProductId]));
        $marks = implode(',', array_fill(0, count($ids), '?'));
        $db->prepare("DELETE FROM stock_movements WHERE product_id IN ({$marks})")->execute($ids);
    }
    if ($saleId) {
        $db->prepare('DELETE FROM sale_items WHERE sale_id = ?')->execute([$saleId]);
        $db->prepare('DELETE FROM sales WHERE id = ?')->execute([$saleId]);
    }
    if ($productId || $emptyProductId) {
        $ids = array_values(array_filter([$productId, $emptyProductId]));
        $marks = implode(',', array_fill(0, count($ids), '?'));
        $db->prepare("DELETE FROM products WHERE id IN ({$marks})")->execute($ids);
    }
    if ($categoryId) {
        $db->prepare('DELETE FROM categories WHERE id = ?')->execute([$categoryId]);
    }
    if ($testUserId) {
        $db->prepare('DELETE FROM users WHERE id = ?')->execute([$testUserId]);
    }
    if ($testAdminId) {
        $db->prepare('DELETE FROM users WHERE id = ?')->execute([$testAdminId]);
    }
}

echo "All integration checks passed; temporary test records were removed.\n";
ob_end_flush();

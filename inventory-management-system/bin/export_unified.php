<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

define('APP_ROOT', realpath(dirname(__DIR__)) ?: dirname(__DIR__));
require APP_ROOT . '/src/bootstrap.php';

use Inventory\Core\Database;

try {
    $pdo = Database::connection();
    $tables = [
        'users' => 'SELECT id, name, email, password_hash, role, is_active, created_at FROM users ORDER BY id',
        'categories' => 'SELECT id, name, description, is_active FROM categories ORDER BY id',
        'products' => 'SELECT id, sku, name, description, category_id, purchase_price, selling_price, quantity, min_stock, image_path, is_active, created_at FROM products ORDER BY id',
        'sales' => 'SELECT id, sale_number, sold_by, total_amount, created_at FROM sales ORDER BY id',
        'sale_items' => 'SELECT id, sale_id, product_id, product_name, sku, quantity, unit_price, subtotal FROM sale_items ORDER BY id',
        'stock_movements' => 'SELECT id, product_id, user_id, sale_id, movement_type, quantity_change, quantity_before, quantity_after, notes, created_at FROM stock_movements ORDER BY id',
    ];

    $export = [];
    foreach ($tables as $name => $sql) {
        $export[$name] = $pdo->query($sql)->fetchAll();
    }
    foreach ($export['products'] as &$product) {
        $imagePath = (string)($product['image_path'] ?? '');
        $filename = basename($imagePath);
        $sourceImage = APP_ROOT . '/storage/uploads/products/' . $filename;
        if ($filename !== '' && $filename === $imagePath && is_file($sourceImage)) {
            $size = filesize($sourceImage);
            if ($size !== false && $size > 0 && $size <= 2 * 1024 * 1024) {
                $imageBytes = file_get_contents($sourceImage);
                if ($imageBytes !== false) {
                    $product['image_data_base64'] = base64_encode($imageBytes);
                }
            }
        }
    }
    unset($product);
    $json = json_encode($export, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    fwrite(STDOUT, $json);
} catch (Throwable $error) {
    fwrite(STDERR, 'Could not export inventory data: ' . $error->getMessage() . PHP_EOL);
    exit(1);
}

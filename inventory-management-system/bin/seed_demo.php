<?php
declare(strict_types=1);

use Inventory\Core\Database;

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require dirname(__DIR__) . '/src/bootstrap.php';

$db = Database::connection();
$db->beginTransaction();
try {
    $initialAdminPassword = getenv('INITIAL_ADMIN_PASSWORD');
    $users = $db->prepare('SELECT id FROM users WHERE email = ?');
    $users->execute(['demo@quantico.local']);
    $userId = $users->fetchColumn();
    if (!$userId) {
        if ($initialAdminPassword === false || strlen($initialAdminPassword) < 12) {
            throw new RuntimeException('Set INITIAL_ADMIN_PASSWORD to at least 12 characters before creating the first administrator.');
        }
        $db->prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
            ->execute([
                'Demo Administrator',
                'demo@quantico.local',
                password_hash($initialAdminPassword, PASSWORD_DEFAULT),
                'admin',
            ]);
        $userId = (int)$db->lastInsertId();
    }

    $definitions = [
        ['Running Shoes', 'Running footwear'],
        ['Tennis Shoes', 'Tennis footwear'],
        ['Football Shoes', 'Football footwear'],
        ['Lifestyle Sneakers', 'Lifestyle footwear'],
    ];
    $categoryIds = [];
    $categoryInsert = $db->prepare(
        'INSERT INTO categories (name, description) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)'
    );
    foreach ($definitions as [$name, $description]) {
        $categoryInsert->execute([$name, $description]);
        $categoryIds[$name] = (int)$db->lastInsertId();
    }

    $products = [
        ['NK-ZOOMX-001', 'Nike ZoomX', 'Running Shoes', 125.00, 250.00, 33, 10],
        ['AD-ADIZERO-002', 'Adidas Adizero Pro', 'Running Shoes', 110.00, 220.00, 30, 30],
        ['NK-PEG40-003', 'Nike Air Zoom Pegasus 40', 'Running Shoes', 95.00, 190.00, 18, 18],
        ['AD-BARRICADE-004', 'Adidas Barricade Tennis', 'Tennis Shoes', 90.00, 180.00, 12, 12],
        ['NK-VAPOR-005', 'NikeCourt Air Zoom Vapor', 'Tennis Shoes', 105.00, 210.00, 8, 21],
        ['NK-VOMERO5-006', 'Nike Zoom Vomero 5', 'Running Shoes', 64.00, 128.00, 9, 15],
        ['NK-MERCURIAL-007', 'Nike Mercurial Superfly 10 Academy TF', 'Football Shoes', 100.00, 200.00, 0, 18],
        ['NK-DUNK-008', 'Nike Dunk Low Retro Redwood', 'Lifestyle Sneakers', 150.00, 300.00, 0, 15],
    ];
    $productInsert = $db->prepare(
        'INSERT INTO products
         (sku, name, category_id, purchase_price, selling_price, quantity, min_stock, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)'
    );
    $movementInsert = $db->prepare(
        "INSERT INTO stock_movements
         (product_id, user_id, movement_type, quantity_change, quantity_before, quantity_after, notes)
         SELECT ?, ?, 'stock_in', ?, 0, ?, 'Demo opening stock'
         WHERE ? > 0 AND NOT EXISTS
           (SELECT 1 FROM stock_movements WHERE product_id = ? AND notes = 'Demo opening stock')"
    );
    foreach ($products as [$sku, $name, $category, $cost, $price, $quantity, $minimum]) {
        $productInsert->execute([
            $sku, $name, $categoryIds[$category], $cost, $price, $quantity, $minimum, $userId,
        ]);
        $productId = (int)$db->lastInsertId();
        $movementInsert->execute([$productId, $userId, $quantity, $quantity, $quantity, $productId]);
    }
    $db->commit();
    fwrite(STDOUT, "Demo data is ready.\n");
} catch (Throwable $error) {
    if ($db->inTransaction()) {
        $db->rollBack();
    }
    fwrite(STDERR, 'Seeding failed: ' . $error->getMessage() . PHP_EOL);
    exit(1);
}

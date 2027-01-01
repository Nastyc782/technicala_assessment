<?php
declare(strict_types=1);

namespace Inventory\Services;

use DomainException;
use PDO;
use Throwable;

final class InventoryService
{
    public function __construct(private readonly PDO $db)
    {
    }

    public function products(string $search = '', ?int $categoryId = null, bool $includeArchived = false): array
    {
        $sql = 'SELECT p.*, c.name AS category_name FROM products p
            JOIN categories c ON c.id = p.category_id WHERE 1=1';
        $params = [];
        $sql .= $includeArchived ? ' AND p.is_active = 0' : ' AND p.is_active = 1';
        if ($search !== '') {
            $sql .= ' AND (p.name LIKE ? OR p.sku LIKE ? OR p.description LIKE ?)';
            $term = '%' . $search . '%';
            array_push($params, $term, $term, $term);
        }
        if ($categoryId !== null && $categoryId > 0) {
            $sql .= ' AND p.category_id = ?';
            $params[] = $categoryId;
        }
        $sql .= ' ORDER BY p.name';
        $statement = $this->db->prepare($sql);
        $statement->execute($params);
        return $statement->fetchAll();
    }

    public function product(int $id): ?array
    {
        $statement = $this->db->prepare(
            'SELECT p.*, c.name AS category_name FROM products p
             JOIN categories c ON c.id = p.category_id WHERE p.id = ?'
        );
        $statement->execute([$id]);
        $product = $statement->fetch();
        return $product ?: null;
    }

    public function categories(bool $includeArchived = false): array
    {
        $sql = 'SELECT c.*, COUNT(p.id) AS product_count
            FROM categories c LEFT JOIN products p ON p.category_id = c.id';
        if (!$includeArchived) {
            $sql .= ' WHERE c.is_active = 1';
        }
        $sql .= ' GROUP BY c.id ORDER BY c.name';
        return $this->db->query($sql)->fetchAll();
    }

    public function saveProduct(array $input, int $userId, ?int $id = null, ?string $imagePath = null): int
    {
        $sku = strtoupper(trim((string)($input['sku'] ?? '')));
        $name = trim((string)($input['name'] ?? ''));
        $description = trim((string)($input['description'] ?? ''));
        $categoryId = filter_var($input['category_id'] ?? null, FILTER_VALIDATE_INT);
        $purchasePrice = $this->validatedMoney($input['purchase_price'] ?? null, 'Purchase price');
        $sellingPrice = $this->validatedMoney($input['selling_price'] ?? null, 'Selling price');
        $minStock = filter_var($input['min_stock'] ?? null, FILTER_VALIDATE_INT);
        $initialQuantity = filter_var($input['quantity'] ?? 0, FILTER_VALIDATE_INT);

        if ($sku === '' || strlen($sku) > 64 || !preg_match('/^[A-Z0-9][A-Z0-9._-]*$/', $sku)) {
            throw new DomainException('Enter a valid product code (letters, numbers, dot, dash or underscore).');
        }
        if ($name === '' || mb_strlen($name) > 160) {
            throw new DomainException('Product name is required and must be 160 characters or fewer.');
        }
        if (!$categoryId || $categoryId < 1) {
            throw new DomainException('Select a valid category.');
        }
        if ($minStock === false || $minStock < 0 || $minStock > 2147483647
            || $initialQuantity === false || $initialQuantity < 0 || $initialQuantity > 2147483647) {
            throw new DomainException('Stock and minimum threshold must be non-negative whole numbers.');
        }
        if ($id !== null && $initialQuantity !== 0) {
            throw new DomainException('Use Stock Management to change the stock of an existing product.');
        }
        if (mb_strlen($description) > 5000) {
            throw new DomainException('Description must be 5,000 characters or fewer.');
        }

        $category =         $this->db->prepare('SELECT id FROM categories WHERE id = ? AND is_active = 1');
        $category->execute([$categoryId]);
        if (!$category->fetchColumn()) {
            throw new DomainException('The selected category is unavailable.');
        }

        try {
            $this->db->beginTransaction();
            if ($id === null) {
                $statement = $this->db->prepare(
                    'INSERT INTO products
                     (sku, name, description, category_id, purchase_price, selling_price, quantity, min_stock, image_path, created_by)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                );
                $statement->execute([
                    $sku, $name, $description ?: null, $categoryId, $purchasePrice,
                    $sellingPrice, $initialQuantity, $minStock, $imagePath, $userId,
                ]);
                $id = (int)$this->db->lastInsertId();
                if ($initialQuantity > 0) {
                    $movement = $this->db->prepare(
                        "INSERT INTO stock_movements
                         (product_id, user_id, movement_type, quantity_change, quantity_before, quantity_after, notes)
                         VALUES (?, ?, 'stock_in', ?, 0, ?, 'Opening stock')"
                    );
                    $movement->execute([$id, $userId, $initialQuantity, $initialQuantity]);
                }
            } else {
                $statement = $this->db->prepare(
                    'UPDATE products SET sku = ?, name = ?, description = ?, category_id = ?,
                     purchase_price = ?, selling_price = ?, min_stock = ?,
                     image_path = COALESCE(?, image_path) WHERE id = ? AND is_active = 1'
                );
                $statement->execute([
                    $sku, $name, $description ?: null, $categoryId, $purchasePrice,
                    $sellingPrice, $minStock, $imagePath, $id,
                ]);
                if ($statement->rowCount() === 0 && !$this->product($id)) {
                    throw new DomainException('Product not found.');
                }
            }
            $this->db->commit();
            return $id;
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            if ($error instanceof \PDOException && (string)$error->getCode() === '23000') {
                throw new DomainException('That SKU is already in use.', 0, $error);
            }
            throw $error;
        }
    }

    public function archiveProduct(int $id): void
    {
        $statement = $this->db->prepare(
            'UPDATE products SET is_active = 0 WHERE id = ? AND is_active = 1 AND quantity = 0'
        );
        $statement->execute([$id]);
        if ($statement->rowCount() !== 1) {
            throw new DomainException('Product not found, already archived, or still has stock. Stock it out before archiving.');
        }
    }

    public function saveCategory(array $input, ?int $id = null): void
    {
        $name = trim((string)($input['name'] ?? ''));
        $description = trim((string)($input['description'] ?? ''));
        if ($name === '' || mb_strlen($name) > 100) {
            throw new DomainException('Category name is required and must be 100 characters or fewer.');
        }
        if (mb_strlen($description) > 500) {
            throw new DomainException('Category description must be 500 characters or fewer.');
        }
        try {
            if ($id === null) {
                $statement = $this->db->prepare('INSERT INTO categories (name, description) VALUES (?, ?)');
                $statement->execute([$name, $description ?: null]);
            } else {
                $statement = $this->db->prepare(
                    'UPDATE categories SET name = ?, description = ? WHERE id = ? AND is_active = 1'
                );
                $statement->execute([$name, $description ?: null, $id]);
                if ($statement->rowCount() === 0) {
                    $exists = $this->db->prepare('SELECT id FROM categories WHERE id = ? AND is_active = 1');
                    $exists->execute([$id]);
                    if (!$exists->fetchColumn()) {
                        throw new DomainException('Category not found.');
                    }
                }
            }
        } catch (\PDOException $error) {
            if ((string)$error->getCode() === '23000') {
                throw new DomainException('That category name already exists.', 0, $error);
            }
            throw $error;
        }
    }

    public function archiveCategory(int $id): void
    {
        $this->db->beginTransaction();
        try {
            $category = $this->db->prepare('SELECT id FROM categories WHERE id = ? AND is_active = 1 FOR UPDATE');
            $category->execute([$id]);
            if (!$category->fetchColumn()) {
                throw new DomainException('Category not found.');
            }
            $products = $this->db->prepare('SELECT COUNT(*) FROM products WHERE category_id = ? AND is_active = 1');
            $products->execute([$id]);
            if ((int)$products->fetchColumn() > 0) {
                throw new DomainException('Move or archive this category’s products before archiving the category.');
            }
            $this->db->prepare('UPDATE categories SET is_active = 0 WHERE id = ?')->execute([$id]);
            $this->db->commit();
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $error;
        }
    }

    public function recordMovement(int $productId, int $userId, string $type, int $quantity, string $notes): void
    {
        if (!in_array($type, ['stock_in', 'stock_out', 'adjustment'], true) || $quantity === 0) {
            throw new DomainException('Choose a movement type and a non-zero whole number quantity.');
        }
        if ($type !== 'adjustment' && $quantity < 1) {
            throw new DomainException('Stock in and stock out quantities must be positive.');
        }
        if (mb_strlen($notes) > 500) {
            throw new DomainException('Notes must be 500 characters or fewer.');
        }
        $this->db->beginTransaction();
        try {
            $query = $this->db->prepare('SELECT quantity FROM products WHERE id = ? AND is_active = 1 FOR UPDATE');
            $query->execute([$productId]);
            $before = $query->fetchColumn();
            if ($before === false) {
                throw new DomainException('Product not found.');
            }
            $before = (int)$before;
            $delta = match ($type) {
                'stock_in' => $quantity,
                'stock_out' => -$quantity,
                default => $quantity,
            };
            $after = $before + $delta;
            if ($after < 0) {
                throw new DomainException('Stock movement would make the available quantity negative.');
            }
            if ($after > 2147483647 || abs($delta) > 2147483647) {
                throw new DomainException('The resulting stock quantity is too large.');
            }
            $this->db->prepare('UPDATE products SET quantity = ? WHERE id = ?')->execute([$after, $productId]);
            $this->db->prepare(
                'INSERT INTO stock_movements
                 (product_id, user_id, movement_type, quantity_change, quantity_before, quantity_after, notes)
                 VALUES (?, ?, ?, ?, ?, ?, ?)'
            )->execute([$productId, $userId, $type, $delta, $before, $after, $notes ?: null]);
            $this->db->commit();
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $error;
        }
    }

    public function movements(int $limit = 100): array
    {
        $limit = max(1, min(500, $limit));
        return $this->db->query(
            'SELECT m.*, p.name AS product_name, p.sku, u.name AS user_name
             FROM stock_movements m
             JOIN products p ON p.id = m.product_id
             LEFT JOIN users u ON u.id = m.user_id
             ORDER BY m.id DESC LIMIT ' . $limit
        )->fetchAll();
    }

    private function validatedMoney(mixed $value, string $label): string
    {
        $value = trim((string)$value);
        if (!preg_match('/^\d{1,10}(?:\.\d{1,2})?$/', $value)) {
            throw new DomainException($label . ' must be a non-negative amount with up to two decimals.');
        }
        [$whole, $fraction] = array_pad(explode('.', $value, 2), 2, '');
        return $whole . '.' . str_pad($fraction, 2, '0');
    }
}

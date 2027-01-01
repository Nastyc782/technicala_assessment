<?php
declare(strict_types=1);

namespace Inventory\Services;

use DomainException;
use PDO;
use Throwable;

final class SalesService
{
    public function __construct(private readonly PDO $db)
    {
    }

    public function create(array $requestedItems, int $userId): int
    {
        $items = [];
        foreach ($requestedItems as $item) {
            $productId = filter_var($item['product_id'] ?? null, FILTER_VALIDATE_INT);
            $quantity = filter_var($item['quantity'] ?? null, FILTER_VALIDATE_INT);
            if (!$productId || $productId < 1 || !$quantity || $quantity < 1) {
                throw new DomainException('Each sale line needs a product and a positive whole-number quantity.');
            }
            $items[$productId] = ($items[$productId] ?? 0) + $quantity;
        }
        if ($items === []) {
            throw new DomainException('Add at least one product to the sale.');
        }
        if (count($items) > 50) {
            throw new DomainException('A sale can contain at most 50 different products.');
        }
        ksort($items, SORT_NUMERIC);

        $this->db->beginTransaction();
        try {
            $locked = [];
            $lock = $this->db->prepare(
                'SELECT id, sku, name, selling_price, quantity
                 FROM products WHERE id = ? AND is_active = 1 FOR UPDATE'
            );
            foreach ($items as $productId => $quantity) {
                $lock->execute([$productId]);
                $product = $lock->fetch();
                if (!$product) {
                    throw new DomainException('One of the selected products is unavailable.');
                }
                if ($quantity > (int)$product['quantity']) {
                    throw new DomainException(
                        sprintf('Not enough stock for %s. Available: %d.', $product['name'], $product['quantity'])
                    );
                }
                $locked[$productId] = $product;
            }

            $preparedItems = [];
            $totalCents = 0;
            foreach ($items as $productId => $quantity) {
                $product = $locked[$productId];
                $unitCents = self::moneyToCents((string)$product['selling_price']);
                $maximumTotalCents = 99999999999999;
                if ($unitCents > 0 && $quantity > intdiv($maximumTotalCents, $unitCents)) {
                    throw new DomainException('Sale total is larger than the database supports.');
                }
                $subtotalCents = $unitCents * $quantity;
                if ($totalCents > $maximumTotalCents - $subtotalCents) {
                    throw new DomainException('Sale total is larger than the database supports.');
                }
                $totalCents += $subtotalCents;
                $preparedItems[] = [
                    'product' => $product,
                    'quantity' => $quantity,
                    'unit_price' => self::centsToMoney($unitCents),
                    'subtotal' => self::centsToMoney($subtotalCents),
                ];
            }
            $saleNumber = 'QNT-' . gmdate('ymd-His') . '-' . strtoupper(bin2hex(random_bytes(3)));
            $this->db->prepare('INSERT INTO sales (sale_number, sold_by, total_amount) VALUES (?, ?, ?)')
                ->execute([$saleNumber, $userId, self::centsToMoney($totalCents)]);
            $saleId = (int)$this->db->lastInsertId();
            $insertItem = $this->db->prepare(
                'INSERT INTO sale_items (sale_id, product_id, product_name, sku, quantity, unit_price, subtotal)
                 VALUES (?, ?, ?, ?, ?, ?, ?)'
            );
            $updateStock = $this->db->prepare('UPDATE products SET quantity = quantity - ? WHERE id = ?');
            $movement = $this->db->prepare(
                "INSERT INTO stock_movements
                 (product_id, user_id, sale_id, movement_type, quantity_change, quantity_before, quantity_after, notes)
                 VALUES (?, ?, ?, 'sale', ?, ?, ?, ?)"
            );
            foreach ($preparedItems as $item) {
                $product = $item['product'];
                $quantity = $item['quantity'];
                $before = (int)$product['quantity'];
                $after = $before - $quantity;
                $insertItem->execute([
                    $saleId, $product['id'], $product['name'], $product['sku'],
                    $quantity, $item['unit_price'], $item['subtotal'],
                ]);
                $updateStock->execute([$quantity, $product['id']]);
                $movement->execute([
                    $product['id'], $userId, $saleId, -$quantity, $before, $after,
                    'Sale ' . $saleNumber,
                ]);
            }
            $this->db->commit();
            return $saleId;
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $error;
        }
    }

    public function list(string $from = '', string $to = ''): array
    {
        $sql = 'SELECT s.*, u.name AS cashier_name FROM sales s LEFT JOIN users u ON u.id = s.sold_by WHERE 1=1';
        $params = [];
        if ($from !== '') {
            $sql .= ' AND s.created_at >= ?';
            $params[] = $from . ' 00:00:00';
        }
        if ($to !== '') {
            $sql .= ' AND s.created_at < DATE_ADD(?, INTERVAL 1 DAY)';
            $params[] = $to;
        }
        $sql .= ' ORDER BY s.id DESC LIMIT 300';
        $statement = $this->db->prepare($sql);
        $statement->execute($params);
        return $statement->fetchAll();
    }

    public function receipt(int $id): ?array
    {
        $saleQuery = $this->db->prepare(
            'SELECT s.*, u.name AS cashier_name FROM sales s LEFT JOIN users u ON u.id = s.sold_by WHERE s.id = ?'
        );
        $saleQuery->execute([$id]);
        $sale = $saleQuery->fetch();
        if (!$sale) {
            return null;
        }
        $items = $this->db->prepare('SELECT * FROM sale_items WHERE sale_id = ? ORDER BY id');
        $items->execute([$id]);
        $sale['items'] = $items->fetchAll();
        return $sale;
    }

    private static function moneyToCents(string $amount): int
    {
        [$whole, $fraction] = array_pad(explode('.', $amount, 2), 2, '0');
        return ((int)$whole * 100) + (int)str_pad(substr($fraction, 0, 2), 2, '0');
    }

    private static function centsToMoney(int $cents): string
    {
        return sprintf('%d.%02d', intdiv($cents, 100), $cents % 100);
    }
}

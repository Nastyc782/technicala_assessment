<?php
declare(strict_types=1);

namespace Inventory\Services;

use PDO;

final class ReportService
{
    public function __construct(private readonly PDO $db)
    {
    }

    public function inventory(string $mode = 'all'): array
    {
        $condition = match ($mode) {
            'low' => 'p.quantity > 0 AND p.quantity < p.min_stock',
            'out' => 'p.quantity = 0',
            default => '1=1',
        };
        $statement = $this->db->query(
            'SELECT p.sku, p.name, c.name AS category, p.purchase_price, p.selling_price,
                    p.quantity, p.min_stock, p.quantity * p.purchase_price AS stock_value
             FROM products p JOIN categories c ON c.id = p.category_id
             WHERE p.is_active = 1 AND ' . $condition . ' ORDER BY p.name'
        );
        return $statement->fetchAll();
    }

    public function sales(string $from, string $to): array
    {
        $statement = $this->db->prepare(
            'SELECT s.id, s.sale_number, s.created_at, s.total_amount, u.name AS cashier_name,
                    COUNT(si.id) AS line_count, COALESCE(SUM(si.quantity), 0) AS units
             FROM sales s LEFT JOIN users u ON u.id = s.sold_by
             LEFT JOIN sale_items si ON si.sale_id = s.id
             WHERE s.created_at >= ? AND s.created_at < DATE_ADD(?, INTERVAL 1 DAY)
             GROUP BY s.id ORDER BY s.created_at DESC'
        );
        $statement->execute([$from . ' 00:00:00', $to]);
        return $statement->fetchAll();
    }

    public function performance(string $from, string $to): array
    {
        $statement = $this->db->prepare(
            'SELECT si.product_name AS name, si.sku, SUM(si.quantity) AS units_sold,
                    SUM(si.subtotal) AS revenue
             FROM sale_items si JOIN sales s ON s.id = si.sale_id
             WHERE s.created_at >= ? AND s.created_at < DATE_ADD(?, INTERVAL 1 DAY)
             GROUP BY si.product_id, si.product_name, si.sku
             ORDER BY units_sold DESC, revenue DESC LIMIT 50'
        );
        $statement->execute([$from . ' 00:00:00', $to]);
        return $statement->fetchAll();
    }
}

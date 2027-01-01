<?php
declare(strict_types=1);

namespace Inventory\Services;

use PDO;

final class DashboardService
{
    public function __construct(private readonly PDO $db)
    {
    }

    public function summary(): array
    {
        $row = $this->db->query(
            'SELECT COUNT(*) AS total_products,
                    COALESCE(SUM(quantity), 0) AS total_quantity,
                    COALESCE(SUM(quantity * purchase_price), 0) AS inventory_value,
                    COALESCE(SUM(quantity > 0 AND quantity >= min_stock), 0) AS in_stock,
                    COALESCE(SUM(quantity > 0 AND quantity < min_stock), 0) AS low_stock,
                    COALESCE(SUM(quantity = 0), 0) AS out_of_stock
             FROM products WHERE is_active = 1'
        )->fetch();
        $row['sales_today'] = (string)$this->db->query(
            'SELECT COALESCE(SUM(total_amount), 0) FROM sales WHERE created_at >= CURDATE()'
        )->fetchColumn();
        $row['sales_month'] = (string)$this->db->query(
            'SELECT COALESCE(SUM(total_amount), 0) FROM sales
             WHERE created_at >= DATE_FORMAT(CURDATE(), "%Y-%m-01")'
        )->fetchColumn();
        $row['recent_sales'] = $this->db->query(
            'SELECT s.*, u.name AS cashier_name FROM sales s
             LEFT JOIN users u ON u.id = s.sold_by
             ORDER BY s.id DESC LIMIT 6'
        )->fetchAll();
        $row['low_products'] = $this->db->query(
            'SELECT id, sku, name, quantity, min_stock FROM products
             WHERE is_active = 1 AND (quantity = 0 OR quantity < min_stock)
             ORDER BY quantity ASC, name LIMIT 8'
        )->fetchAll();
        $row['category_totals'] = $this->db->query(
            'SELECT c.name, COUNT(p.id) AS product_count, COALESCE(SUM(p.quantity), 0) AS units
             FROM categories c LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
             WHERE c.is_active = 1 GROUP BY c.id ORDER BY units DESC LIMIT 6'
        )->fetchAll();
        return $row;
    }
}

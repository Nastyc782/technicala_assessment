<?php
use function Inventory\e;
use function Inventory\money;
$stats = [
    ['Total products', number_format((int)$summary['total_products']), 'products', '▦', 'sky'],
    ['Total stock units', number_format((int)$summary['total_quantity']), 'available units', '⇧', 'violet'],
    ['Inventory value', money($summary['inventory_value']), 'at purchase cost', '$', 'green'],
    ['In stock', number_format((int)$summary['in_stock']), 'above reorder level', '✓', 'blue'],
    ['Low stock', number_format((int)$summary['low_stock']), 'need reordering', '!', 'orange'],
    ['Out of stock', number_format((int)$summary['out_of_stock']), 'items unavailable', '×', 'red'],
];
$maxUnits = 1;
foreach ($summary['category_totals'] as $category) $maxUnits = max($maxUnits, (int)$category['units']);
?>
<section class="page-heading">
  <div><p class="eyebrow">TUESDAY, <?= e(strtoupper(date('F j, Y'))) ?></p><h1>Good day, <?= e(explode(' ', $user['name'])[0]) ?> <span class="wave">✦</span></h1><p class="page-subtitle">Here’s your inventory overview. Keep your stock moving.</p></div>
  <div class="heading-actions"><a class="btn btn-outline-secondary" href="?page=reports">View reports</a><?php if (\Inventory\Core\Auth::can('sales')): ?><a class="btn btn-primary" href="?page=sale-new"><span>＋</span> New sale</a><?php endif; ?></div>
</section>
<section class="stats-grid" aria-label="Inventory statistics">
  <?php foreach ($stats as [$label, $value, $hint, $icon, $color]): ?>
    <article class="stat-card">
      <div class="stat-top"><span><?= e($label) ?></span><span class="stat-icon <?= e($color) ?>"><?= e($icon) ?></span></div>
      <strong class="stat-value"><?= e($value) ?></strong><small class="stat-hint"><?= e($hint) ?></small>
    </article>
  <?php endforeach; ?>
</section>
<section class="dashboard-grid">
  <article class="panel sales-panel">
    <div class="panel-heading"><div><h2>Sales overview</h2><p>Revenue collected from recorded sales</p></div><span class="select-static">This month <span>⌄</span></span></div>
    <div class="sales-numbers"><div><small>Month to date</small><strong><?= e(money($summary['sales_month'])) ?></strong></div><span class="trend-pill">Today <?= e(money($summary['sales_today'])) ?></span></div>
    <div class="chart-bars" role="img" aria-label="Sales totals by product category">
      <?php foreach ($summary['category_totals'] as $category): $height = max(8, (int)round((int)$category['units'] / $maxUnits * 100)); ?>
        <div class="chart-column"><div class="chart-bar" style="height:<?= $height ?>%"><span><?= number_format((int)$category['units']) ?></span></div><small><?= e($category['name']) ?></small></div>
      <?php endforeach; ?>
      <?php if (!$summary['category_totals']): ?><p class="empty-note">Add products to see inventory distribution.</p><?php endif; ?>
    </div>
  </article>
  <article class="panel alerts-panel">
    <div class="panel-heading"><div><h2>Stock alerts</h2><p>Products at or below reorder point</p></div><a class="panel-link" href="?page=reports&mode=low">View all →</a></div>
    <?php if (!$summary['low_products']): ?><div class="empty-state"><span>✓</span><b>All stock levels look good</b><small>No products need reordering today.</small></div>
    <?php else: foreach ($summary['low_products'] as $item): ?>
      <div class="alert-product"><span class="product-mini"><?= e(mb_strtoupper(mb_substr($item['name'], 0, 1))) ?></span><div class="alert-product-name"><b><?= e($item['name']) ?></b><small><?= e($item['sku']) ?></small></div><span class="qty-alert <?= (int)$item['quantity'] === 0 ? 'zero' : '' ?>"><?= (int)$item['quantity'] === 0 ? 'Out of stock' : (int)$item['quantity'] . ' left' ?></span></div>
    <?php endforeach; endif; ?>
  </article>
  <article class="panel recent-panel">
    <div class="panel-heading"><div><h2>Recent sales</h2><p>Your latest completed transactions</p></div><a class="panel-link" href="?page=sales">All sales →</a></div>
    <?php if (!$summary['recent_sales']): ?><div class="empty-state"><span>↗</span><b>No sales recorded yet</b><small>New sales will appear here.</small></div>
    <?php else: ?><div class="table-responsive"><table class="table align-middle data-table"><thead><tr><th>Sale</th><th>Cashier</th><th>Date</th><th class="text-end">Total</th></tr></thead><tbody>
      <?php foreach ($summary['recent_sales'] as $sale): ?><tr><td><a class="sale-number" href="?page=receipt&id=<?= (int)$sale['id'] ?>"><?= e($sale['sale_number']) ?></a></td><td><?= e($sale['cashier_name'] ?? 'Former user') ?></td><td><?= e(date('M j, H:i', strtotime($sale['created_at']))) ?></td><td class="text-end fw-semibold"><?= e(money($sale['total_amount'])) ?></td></tr><?php endforeach; ?>
    </tbody></table></div><?php endif; ?>
  </article>
</section>

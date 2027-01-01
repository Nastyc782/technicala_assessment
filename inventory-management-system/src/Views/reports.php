<?php
use function Inventory\e;
use function Inventory\money;
$columns = match ($mode) {
    'sales' => ['sale_number' => 'Sale number', 'created_at' => 'Date', 'cashier_name' => 'Cashier', 'line_count' => 'Lines', 'units' => 'Units', 'total_amount' => 'Total'],
    'performance' => ['name' => 'Product', 'sku' => 'SKU', 'units_sold' => 'Units sold', 'revenue' => 'Revenue'],
    default => ['sku' => 'SKU', 'name' => 'Product', 'category' => 'Category', 'purchase_price' => 'Purchase price', 'selling_price' => 'Selling price', 'quantity' => 'Stock', 'min_stock' => 'Threshold', 'stock_value' => 'Stock value'],
};
$modeLabels = ['inventory' => 'Inventory value', 'low' => 'Low stock', 'out' => 'Out of stock', 'sales' => 'Sales', 'performance' => 'Product performance'];
?>
<section class="page-heading">
  <div><p class="eyebrow">INSIGHTS & EXPORTS</p><h1>Reports</h1><p class="page-subtitle">Review inventory levels, sale totals and product performance.</p></div>
</section>
<section class="panel table-panel">
  <div class="panel-toolbar report-toolbar">
    <div><h2><?= e($modeLabels[$mode]) ?></h2><p><?= count($rows) ?> report row<?= count($rows) === 1 ? '' : 's' ?></p></div>
    <form method="get" class="filter-form"><input type="hidden" name="page" value="reports">
      <select class="form-select" name="mode" aria-label="Report type"><?php foreach ($modeLabels as $key => $label): ?><option value="<?= e($key) ?>" <?= $mode === $key ? 'selected' : '' ?>><?= e($label) ?></option><?php endforeach; ?></select>
      <label class="filter-date"><span>From</span><input type="date" name="from" value="<?= e($from) ?>"></label>
      <label class="filter-date"><span>To</span><input type="date" name="to" value="<?= e($to) ?>"></label>
      <button class="btn btn-light" type="submit">Run report</button>
      <button class="btn btn-outline-secondary" type="submit" name="export" value="csv">Export CSV</button>
    </form>
  </div>
  <div class="table-responsive"><table class="table align-middle data-table"><thead><tr><?php foreach ($columns as $label): ?><th><?= e($label) ?></th><?php endforeach; ?></tr></thead><tbody>
    <?php foreach ($rows as $row): ?><tr><?php foreach ($columns as $key => $label):
      $value = $row[$key] ?? '';
      if (in_array($key, ['purchase_price', 'selling_price', 'stock_value', 'total_amount', 'revenue'], true)) $value = money($value);
      if ($key === 'created_at' && $value) $value = date('M j, Y H:i', strtotime((string)$value));
    ?><td><?= e($value) ?></td><?php endforeach; ?></tr><?php endforeach; ?>
    <?php if (!$rows): ?><tr><td colspan="<?= count($columns) ?>"><div class="table-empty"><span>▤</span><b>No records in this report</b><small>Try another date range or report type.</small></div></td></tr><?php endif; ?>
  </tbody></table></div>
</section>

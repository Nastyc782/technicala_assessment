<?php
use function Inventory\csrf_field;
use function Inventory\e;
?>
<section class="page-heading">
  <div><p class="eyebrow">INVENTORY CONTROL</p><h1>Stock movements</h1><p class="page-subtitle">Receive goods, record adjustments and review the audit trail.</p></div>
</section>
<div class="content-columns stock-columns">
  <section class="panel form-panel compact-panel">
    <div class="panel-heading"><div><h2>Record a movement</h2><p>Every change is recorded with its before/after count.</p></div></div>
    <?php if (!$products): ?><div class="empty-state"><b>No active products</b><small>Add a product before recording stock.</small></div><?php else: ?>
    <form method="post" class="stack-form">
      <?= csrf_field() ?><input type="hidden" name="action" value="stock-movement"><input type="hidden" name="return_page" value="stock">
      <label class="form-label" for="product_id">Product</label><select class="form-select" id="product_id" name="product_id" required><option value="">Select product</option><?php foreach ($products as $product): ?><option value="<?= (int)$product['id'] ?>"><?= e($product['name']) ?> · <?= (int)$product['quantity'] ?> available</option><?php endforeach; ?></select>
      <label class="form-label mt-3" for="movement_type">Movement type</label><select class="form-select" id="movement_type" name="movement_type" required><option value="stock_in">Stock in</option><option value="stock_out">Stock out</option><option value="adjustment">Adjustment (signed difference)</option></select>
      <label class="form-label mt-3" for="quantity">Quantity</label><input class="form-control" id="quantity" name="quantity" type="number" step="1" required placeholder="e.g. 12">
      <div class="form-text">Stock in/out accepts a positive amount. For adjustments, use a positive or negative difference.</div>
      <label class="form-label mt-3" for="notes">Notes</label><textarea class="form-control" id="notes" name="notes" maxlength="500" rows="3" placeholder="Supplier, reason or reference"></textarea>
      <button class="btn btn-primary mt-4" type="submit">Save movement</button>
    </form><?php endif; ?>
  </section>
  <section class="panel table-panel movement-panel">
    <div class="panel-heading"><div><h2>Movement history</h2><p>Latest <?= count($movements) ?> stock changes</p></div></div>
    <div class="table-responsive"><table class="table align-middle data-table"><thead><tr><th>Product</th><th>Type</th><th>Change</th><th>Before → after</th><th>By</th><th>Date</th></tr></thead><tbody>
      <?php foreach ($movements as $movement): ?><tr><td><b><?= e($movement['product_name']) ?></b><small><?= e($movement['sku']) ?></small></td><td><span class="movement-type"><?= e(str_replace('_', ' ', ucfirst($movement['movement_type']))) ?></span><?php if ($movement['notes']): ?><small><?= e($movement['notes']) ?></small><?php endif; ?></td><td class="<?= (int)$movement['quantity_change'] > 0 ? 'text-success' : 'text-danger' ?> fw-semibold"><?= (int)$movement['quantity_change'] > 0 ? '+' : '' ?><?= number_format((int)$movement['quantity_change']) ?></td><td><?= number_format((int)$movement['quantity_before']) ?> <span class="muted">→</span> <?= number_format((int)$movement['quantity_after']) ?></td><td><?= e($movement['user_name'] ?? 'Former user') ?></td><td><?= e(date('M j, Y H:i', strtotime($movement['created_at']))) ?></td></tr><?php endforeach; ?>
      <?php if (!$movements): ?><tr><td colspan="6" class="text-center py-5 text-muted">No stock movements have been recorded.</td></tr><?php endif; ?>
    </tbody></table></div>
  </section>
</div>

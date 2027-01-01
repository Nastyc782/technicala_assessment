<?php
use function Inventory\e;
use function Inventory\money;
?>
<section class="page-heading no-print">
  <div><p class="eyebrow">COMPLETED TRANSACTION</p><h1>Sale receipt</h1><p class="page-subtitle">Receipt <?= e($sale['sale_number']) ?> · <?= e(date('M j, Y H:i', strtotime($sale['created_at']))) ?></p></div>
  <div class="heading-actions"><a class="btn btn-outline-secondary" href="?page=sales">← All sales</a><button class="btn btn-primary" type="button" onclick="window.print()">Print receipt</button></div>
</section>
<article class="receipt-card">
  <div class="receipt-header"><span class="brand-mark">Q</span><div><h2>Quantico Inventory</h2><small>Sales receipt</small></div><span class="receipt-paid">PAID</span></div>
  <div class="receipt-meta"><div><small>Receipt number</small><b><?= e($sale['sale_number']) ?></b></div><div><small>Issued</small><b><?= e(date('F j, Y · H:i', strtotime($sale['created_at']))) ?></b></div><div><small>Cashier</small><b><?= e($sale['cashier_name'] ?? 'Former user') ?></b></div></div>
  <div class="table-responsive"><table class="table receipt-table"><thead><tr><th>Item</th><th>SKU</th><th>Qty</th><th>Unit price</th><th class="text-end">Subtotal</th></tr></thead><tbody>
    <?php foreach ($sale['items'] as $item): ?><tr><td class="fw-semibold"><?= e($item['product_name']) ?></td><td><code><?= e($item['sku']) ?></code></td><td><?= (int)$item['quantity'] ?></td><td><?= e(money($item['unit_price'])) ?></td><td class="text-end"><?= e(money($item['subtotal'])) ?></td></tr><?php endforeach; ?>
  </tbody></table></div>
  <div class="receipt-total"><span>Total paid</span><strong><?= e(money($sale['total_amount'])) ?></strong></div>
  <p class="receipt-thanks">Thank you for your purchase.</p>
</article>

<?php
use function Inventory\e;
use function Inventory\money;
?>
<section class="page-heading">
  <div><p class="eyebrow">CHECKOUT & RECEIPTS</p><h1>Sales</h1><p class="page-subtitle">Recorded sales reduce product stock automatically.</p></div>
  <a class="btn btn-primary" href="?page=sale-new">＋ New sale</a>
</section>
<section class="panel table-panel">
  <div class="panel-toolbar">
    <div><h2>Sales history</h2><p>Completed sales are immutable so the audit trail stays accurate.</p></div>
    <form method="get" class="filter-form"><input type="hidden" name="page" value="sales"><label class="filter-date"><span>From</span><input type="date" name="from" value="<?= e($from) ?>"></label><label class="filter-date"><span>To</span><input type="date" name="to" value="<?= e($to) ?>"></label><button class="btn btn-light" type="submit">Apply</button></form>
  </div>
  <div class="table-responsive"><table class="table align-middle data-table"><thead><tr><th>Receipt</th><th>Date & time</th><th>Cashier</th><th>Total</th><th class="text-end">Details</th></tr></thead><tbody>
    <?php foreach ($sales as $sale): ?><tr><td><a class="sale-number" href="?page=receipt&id=<?= (int)$sale['id'] ?>"><?= e($sale['sale_number']) ?></a></td><td><?= e(date('M j, Y H:i', strtotime($sale['created_at']))) ?></td><td><?= e($sale['cashier_name'] ?? 'Former user') ?></td><td class="fw-semibold"><?= e(money($sale['total_amount'])) ?></td><td class="text-end"><a class="icon-btn" href="?page=receipt&id=<?= (int)$sale['id'] ?>" aria-label="View receipt">↗</a></td></tr><?php endforeach; ?>
    <?php if (!$sales): ?><tr><td colspan="5"><div class="table-empty"><span>↗</span><b>No sales found</b><small>Record a sale to see it in this list.</small></div></td></tr><?php endif; ?>
  </tbody></table></div>
  <div class="table-foot"><span>Showing up to 300 sales</span></div>
</section>

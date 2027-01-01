<?php
use function Inventory\csrf_field;
use function Inventory\e;
use function Inventory\money;
$saleableProducts = array_values(array_filter($products, static fn(array $product): bool => (int)$product['quantity'] > 0));
?>
<section class="page-heading">
  <div><p class="eyebrow">CHECKOUT</p><h1>New sale</h1><p class="page-subtitle">Add one or more products. Stock is checked again during checkout.</p></div>
  <a class="btn btn-outline-secondary" href="?page=sales">← Sales history</a>
</section>
<?php if (!$saleableProducts): ?><div class="panel empty-state"><b>No products have available stock</b><small>Receive stock before creating a sale.</small><a class="btn btn-primary mt-3" href="?page=stock">Record stock in</a></div><?php else: ?>
<form class="panel sale-form" method="post" id="sale-form">
  <?= csrf_field() ?><input type="hidden" name="action" value="sale-create"><input type="hidden" name="return_page" value="sale-new">
  <div class="panel-heading"><div><h2>Sale items</h2><p>Available stock is shown next to each product.</p></div><button class="btn btn-outline-secondary btn-sm" type="button" id="add-sale-line">＋ Add item</button></div>
  <div class="sale-lines" id="sale-lines">
    <div class="sale-line" data-sale-line>
      <label class="sale-product-field"><span>Product</span><select name="items[0][product_id]" class="form-select sale-product" required><option value="">Choose product</option><?php foreach ($saleableProducts as $product): ?><option value="<?= (int)$product['id'] ?>" data-price="<?= e($product['selling_price']) ?>" data-available="<?= (int)$product['quantity'] ?>"><?= e($product['name']) ?> · <?= e($product['sku']) ?> · <?= (int)$product['quantity'] ?> in stock</option><?php endforeach; ?></select></label>
      <label><span>Quantity</span><input class="form-control sale-quantity" type="number" name="items[0][quantity]" min="1" value="1" required></label>
      <div class="line-subtotal"><span>Subtotal</span><b data-subtotal>$0.00</b></div>
      <button type="button" class="icon-btn remove-sale-line" aria-label="Remove item" title="Remove item">×</button>
    </div>
  </div>
  <div class="sale-summary"><div><span>Items</span><b id="sale-item-count">0</b></div><div class="grand-total"><span>Total due</span><strong id="sale-grand-total">$0.00</strong></div></div>
  <div class="form-actions"><a class="btn btn-light" href="?page=sales">Cancel</a><button class="btn btn-primary" type="submit">Complete sale <span>→</span></button></div>
</form><?php endif; ?>

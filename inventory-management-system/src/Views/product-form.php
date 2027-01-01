<?php
use function Inventory\csrf_field;
use function Inventory\e;
use function Inventory\money;
$editing = isset($product);
?>
<section class="page-heading">
  <div><p class="eyebrow">CATALOG MANAGEMENT</p><h1><?= $editing ? 'Edit product' : 'Add a product' ?></h1><p class="page-subtitle"><?= $editing ? 'Update product information and reorder levels.' : 'Add an item to your catalog and set its starting stock.' ?></p></div>
  <a class="btn btn-outline-secondary" href="?page=products">← Back to inventory</a>
</section>
<form class="panel form-panel" method="post" enctype="multipart/form-data">
  <?= csrf_field() ?><input type="hidden" name="action" value="product-save"><input type="hidden" name="return_page" value="products">
  <?php if ($editing): ?><input type="hidden" name="id" value="<?= (int)$product['id'] ?>"><?php endif; ?>
  <div class="form-section"><div class="form-section-title"><span class="form-section-icon">▦</span><div><h2>Product details</h2><p>Keep item identification and pricing accurate.</p></div></div>
    <div class="row g-3">
      <div class="col-md-6"><label class="form-label" for="name">Product name <span class="required">*</span></label><input class="form-control" id="name" name="name" maxlength="160" required value="<?= e($product['name'] ?? '') ?>" placeholder="e.g. Nike ZoomX"></div>
      <div class="col-md-6"><label class="form-label" for="sku">SKU / product code <span class="required">*</span></label><input class="form-control text-uppercase" id="sku" name="sku" maxlength="64" required pattern="[A-Za-z0-9][A-Za-z0-9._-]*" value="<?= e($product['sku'] ?? '') ?>" placeholder="e.g. NK-ZOOMX-001"><div class="form-text">Must be unique; use letters, numbers, dashes or underscores.</div></div>
      <div class="col-md-6"><label class="form-label" for="category_id">Category <span class="required">*</span></label><select class="form-select" id="category_id" name="category_id" required><option value="">Select category</option><?php foreach ($categories as $category): ?><option value="<?= (int)$category['id'] ?>" <?= (int)($product['category_id'] ?? 0) === (int)$category['id'] ? 'selected' : '' ?>><?= e($category['name']) ?></option><?php endforeach; ?></select><?php if (!$categories): ?><div class="form-text text-danger">Create a category before adding products.</div><?php endif; ?></div>
      <div class="col-md-6"><label class="form-label" for="min_stock">Minimum stock threshold <span class="required">*</span></label><input class="form-control" id="min_stock" name="min_stock" type="number" min="0" max="2147483647" required value="<?= e($product['min_stock'] ?? 5) ?>"></div>
      <div class="col-md-6"><label class="form-label" for="purchase_price">Purchase price <span class="required">*</span></label><div class="input-group"><span class="input-group-text">$</span><input class="form-control" id="purchase_price" name="purchase_price" type="number" min="0" step="0.01" max="9999999999.99" required value="<?= e($product['purchase_price'] ?? '') ?>"></div></div>
      <div class="col-md-6"><label class="form-label" for="selling_price">Selling price <span class="required">*</span></label><div class="input-group"><span class="input-group-text">$</span><input class="form-control" id="selling_price" name="selling_price" type="number" min="0" step="0.01" max="9999999999.99" required value="<?= e($product['selling_price'] ?? '') ?>"></div></div>
      <?php if (!$editing): ?><div class="col-md-6"><label class="form-label" for="quantity">Opening quantity</label><input class="form-control" id="quantity" name="quantity" type="number" min="0" max="2147483647" value="0"><div class="form-text">Opening stock is recorded in the movement ledger.</div></div><?php else: ?><div class="col-md-6"><label class="form-label">Available quantity</label><input class="form-control" value="<?= (int)$product['quantity'] ?> units — change from Stock movements" readonly></div><?php endif; ?>
      <div class="col-md-6"><label class="form-label" for="product_image">Product image</label><input class="form-control" id="product_image" name="product_image" type="file" accept="image/jpeg,image/png,image/webp"><div class="form-text">JPG, PNG or WebP, max 2 MB. Optional.</div><?php if ($editing && $product['image_path']): ?><img class="form-preview" src="image.php?id=<?= (int)$product['id'] ?>" alt="Current product image"><?php endif; ?></div>
      <div class="col-12"><label class="form-label" for="description">Description</label><textarea class="form-control" id="description" name="description" rows="3" maxlength="5000" placeholder="Product details..."><?= e($product['description'] ?? '') ?></textarea></div>
    </div>
  </div>
  <div class="form-actions"><a class="btn btn-light" href="?page=products">Cancel</a><button class="btn btn-primary" type="submit" <?= !$categories ? 'disabled' : '' ?>><?= $editing ? 'Save changes' : 'Create product' ?> <span>→</span></button></div>
</form>

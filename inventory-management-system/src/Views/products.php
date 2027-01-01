<?php
use function Inventory\csrf_field;
use function Inventory\e;
use function Inventory\money;
use function Inventory\url;
$canEditProducts = \Inventory\Core\Auth::can('products.write');
?>
<section class="page-heading">
  <div><p class="eyebrow">CATALOG & STOCK LEVELS</p><h1>Inventory</h1><p class="page-subtitle">Manage product details and keep stock accurate.</p></div>
  <div class="heading-actions"><?php if (\Inventory\Core\Auth::can('stock')): ?><a class="btn btn-outline-secondary" href="?page=stock">Stock movement</a><?php endif; ?><?php if ($canEditProducts): ?><a class="btn btn-primary" href="?page=product-form"><span>＋</span> Add product</a><?php endif; ?></div>
</section>
<section class="panel table-panel">
  <div class="panel-toolbar">
    <div><h2>Product list</h2><p><?= count($products) ?> products<?= $includeArchived ? ' including archived items' : '' ?></p></div>
    <form class="filter-form" method="get">
      <input type="hidden" name="page" value="products">
      <label class="search-control"><span>⌕</span><input name="q" value="<?= e($search) ?>" placeholder="Search by name or SKU"></label>
      <select class="form-select" name="category" aria-label="Filter by category"><option value="">All categories</option><?php foreach ($categories as $category): ?><option value="<?= (int)$category['id'] ?>" <?= $categoryId === (int)$category['id'] ? 'selected' : '' ?>><?= e($category['name']) ?></option><?php endforeach; ?></select>
      <?php if ($includeArchived): ?><input type="hidden" name="archived" value="1"><?php endif; ?>
      <button class="btn btn-light" type="submit">Filter</button>
      <?php if ($search !== '' || $categoryId): ?><a class="btn btn-link" href="?page=products">Reset</a><?php endif; ?>
    </form>
  </div>
  <div class="table-responsive">
    <table class="table align-middle data-table inventory-table">
      <thead><tr><th>Product</th><th>Category</th><th>SKU</th><th>Stock</th><th>Purchase price</th><th>Selling price</th><th>Status</th><th class="text-end">Actions</th></tr></thead>
      <tbody>
      <?php foreach ($products as $item):
          $stock = (int)$item['quantity'];
          $state = $stock === 0 ? 'out' : ($stock < (int)$item['min_stock'] ? 'low' : 'healthy');
      ?>
        <tr>
          <td><div class="product-cell"><?php if ($item['image_path']): ?><img class="product-thumb" src="image.php?id=<?= (int)$item['id'] ?>" alt=""><?php else: ?><span class="product-thumb product-placeholder"><?= e(mb_strtoupper(mb_substr($item['name'], 0, 1))) ?></span><?php endif; ?><div><b><?= e($item['name']) ?></b><small><?= e(mb_strimwidth((string)$item['description'], 0, 48, '…')) ?></small></div></div></td>
          <td><?= e($item['category_name']) ?></td><td><code class="sku"><?= e($item['sku']) ?></code></td>
          <td><b><?= number_format($stock) ?></b><small>Min. <?= number_format((int)$item['min_stock']) ?></small></td>
          <td><?= e(money($item['purchase_price'])) ?></td><td class="price-cell"><?= e(money($item['selling_price'])) ?></td>
          <td><?php if (!(bool)$item['is_active']): ?><span class="stock-badge archived">Archived</span><?php else: ?><span class="stock-badge <?= e($state) ?>"><i></i><?= $state === 'healthy' ? 'In stock' : ($state === 'low' ? 'Low stock' : 'Out of stock') ?></span><?php endif; ?></td>
          <td class="text-end actions-cell">
            <?php if ((bool)$item['is_active'] && $canEditProducts): ?><a class="icon-btn" title="Edit product" aria-label="Edit <?= e($item['name']) ?>" href="?page=product-form&id=<?= (int)$item['id'] ?>">✎</a>
            <form class="inline-form" method="post" data-confirm="Archive this product? Its sales and movement history will remain available.">
              <?= csrf_field() ?><input type="hidden" name="action" value="product-archive"><input type="hidden" name="return_page" value="products"><input type="hidden" name="id" value="<?= (int)$item['id'] ?>">
              <button class="icon-btn danger-action" type="submit" title="Archive product" aria-label="Archive <?= e($item['name']) ?>">⌫</button>
            </form><?php endif; ?>
          </td>
        </tr>
      <?php endforeach; ?>
      <?php if (!$products): ?><tr><td colspan="8"><div class="table-empty"><span>▦</span><b>No matching products</b><small>Adjust your search or add your first product.</small></div></td></tr><?php endif; ?>
      </tbody>
    </table>
  </div>
  <div class="table-foot"><span>Showing <?= count($products) ?> result<?= count($products) === 1 ? '' : 's' ?></span><?php if (!$includeArchived): ?><a href="<?= e(url(['page' => 'products', 'archived' => 1])) ?>">View archived items</a><?php else: ?><a href="?page=products">Hide archived items</a><?php endif; ?></div>
</section>

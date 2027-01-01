<?php
use function Inventory\csrf_field;
use function Inventory\e;
?>
<section class="page-heading">
  <div><p class="eyebrow">PRODUCT ORGANIZATION</p><h1>Categories</h1><p class="page-subtitle">Group products and keep catalog filters useful.</p></div>
</section>
<div class="content-columns">
  <section class="panel form-panel compact-panel">
    <div class="panel-heading"><div><h2>Create a category</h2><p>New categories can be assigned to products.</p></div></div>
    <form method="post" class="stack-form">
      <?= csrf_field() ?><input type="hidden" name="action" value="category-save"><input type="hidden" name="return_page" value="categories">
      <label class="form-label" for="category-name">Category name</label><input class="form-control" id="category-name" name="name" maxlength="100" required placeholder="e.g. Running Shoes">
      <label class="form-label mt-3" for="category-description">Description</label><textarea class="form-control" id="category-description" name="description" rows="3" maxlength="500" placeholder="Optional notes"></textarea>
      <button class="btn btn-primary mt-4" type="submit">＋ Add category</button>
    </form>
  </section>
  <section class="panel table-panel">
    <div class="panel-heading"><div><h2>All categories</h2><p>Archived categories remain in historical records.</p></div></div>
    <div class="table-responsive"><table class="table align-middle data-table"><thead><tr><th>Category</th><th>Products</th><th>Status</th><th class="text-end">Action</th></tr></thead><tbody>
      <?php foreach ($categories as $category): $formId = 'category-form-' . (int)$category['id']; ?><tr>
        <td><?php if ($category['is_active'] && \Inventory\Core\Auth::can('categories.write')): ?><input class="form-control form-control-sm" name="name" form="<?= e($formId) ?>" value="<?= e($category['name']) ?>" maxlength="100" required><input class="form-control form-control-sm mt-1" name="description" form="<?= e($formId) ?>" value="<?= e($category['description'] ?? '') ?>" maxlength="500" placeholder="Description"><?php else: ?><b><?= e($category['name']) ?></b><small><?= e($category['description'] ?? '') ?></small><?php endif; ?></td>
        <td><?= number_format((int)$category['product_count']) ?></td>
        <td><span class="stock-badge <?= $category['is_active'] ? 'healthy' : 'archived' ?>"><?= $category['is_active'] ? 'Active' : 'Archived' ?></span></td>
        <td class="text-end"><?php if ($category['is_active'] && \Inventory\Core\Auth::can('categories.write')): ?>
          <form id="<?= e($formId) ?>" method="post" class="inline-form"><?= csrf_field() ?><input type="hidden" name="action" value="category-save"><input type="hidden" name="return_page" value="categories"><input type="hidden" name="id" value="<?= (int)$category['id'] ?>"><button class="icon-btn" type="submit" aria-label="Save category" title="Save changes">✓</button></form>
          <form method="post" class="inline-form" data-confirm="Archive this category? It must not have active products."><?= csrf_field() ?><input type="hidden" name="action" value="category-archive"><input type="hidden" name="return_page" value="categories"><input type="hidden" name="id" value="<?= (int)$category['id'] ?>"><button class="icon-btn danger-action" type="submit" aria-label="Archive category">⌫</button></form>
        <?php else: ?><span class="muted">—</span><?php endif; ?></td>
      </tr><?php endforeach; ?>
      <?php if (!$categories): ?><tr><td colspan="4" class="text-center py-5 text-muted">No categories created yet.</td></tr><?php endif; ?>
    </tbody></table></div>
  </section>
</div>

<?php
use Inventory\Core\Auth;
use Inventory\Core\Flash;
use function Inventory\csrf_field;
use function Inventory\e;
use function Inventory\is_active_page;
use function Inventory\url;

$user = Auth::user();
$currentPage = (string)($_GET['page'] ?? 'dashboard');
$flashes = Flash::consume();
$titleMap = [
    'dashboard' => 'Dashboard',
    'products' => 'Products',
    'product-form' => isset($product) ? 'Edit product' : 'Add product',
    'categories' => 'Categories',
    'stock' => 'Stock management',
    'sales' => 'Sales',
    'sale-new' => 'New sale',
    'receipt' => 'Sales receipt',
    'reports' => 'Reports',
    'users' => 'User management',
];
$title = $titleMap[$page] ?? 'Inventory';
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f5f6f8">
  <title><?= e($title) ?> · Quantico</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link rel="stylesheet" href="assets/css/app.css">
</head>
<body>
<div class="app-shell">
  <aside class="sidebar" id="sidebar">
    <a class="brand" href="<?= e(url(['page' => 'dashboard'])) ?>">
      <span class="brand-mark">Q</span><span class="brand-name">Quantico<small>INVENTORY</small></span>
    </a>
    <div class="nav-caption">WORKSPACE</div>
    <nav class="side-nav" aria-label="Main navigation">
      <?php
      $navItems = [
          ['dashboard', '⌂', 'Dashboard', 'dashboard'],
          ['products', '▦', 'Inventory', 'products'],
          ['categories', '◈', 'Categories', 'categories'],
          ['stock', '⇄', 'Stock movements', 'stock'],
          ['sales', '↗', 'Sales', 'sales'],
          ['reports', '▤', 'Reports', 'reports'],
          ['users', '♙', 'Users', 'users'],
      ];
      foreach ($navItems as [$target, $icon, $label, $ability]):
          if (!Auth::can($ability)) continue;
      ?>
        <a class="nav-link<?= e(is_active_page($target, $currentPage)) ?>" href="<?= e(url(['page' => $target])) ?>">
          <span class="nav-icon" aria-hidden="true"><?= e($icon) ?></span><span><?= e($label) ?></span>
          <?php if ($target === 'products' && isset($summary['low_stock']) && (int)$summary['low_stock'] > 0): ?>
            <span class="nav-count"><?= (int)$summary['low_stock'] ?></span>
          <?php endif; ?>
        </a>
      <?php endforeach; ?>
    </nav>
    <div class="sidebar-bottom">
      <div class="sidebar-help"><span>?</span><div><b>Need a hand?</b><small>Check the quick guide</small></div></div>
      <div class="user-card">
        <div class="user-avatar"><?= e(mb_strtoupper(mb_substr($user['name'], 0, 1))) ?></div>
        <div class="user-meta"><b><?= e($user['name']) ?></b><small><?= e(ucfirst($user['role'])) ?></small></div>
        <form method="post" class="logout-form">
          <?= csrf_field() ?><input type="hidden" name="action" value="logout">
          <button type="submit" class="icon-btn" aria-label="Log out" title="Log out">↪</button>
        </form>
      </div>
    </div>
  </aside>
  <div class="sidebar-scrim" data-sidebar-close></div>
  <div class="main-shell">
    <header class="topbar">
      <button class="mobile-menu icon-btn" data-sidebar-toggle aria-label="Open menu">☰</button>
      <div class="topbar-title"><span class="eyebrow">INVENTORY MANAGEMENT</span><span class="topbar-page"><?= e($title) ?></span></div>
      <form class="global-search" method="get" action="">
        <input type="hidden" name="page" value="products">
        <span aria-hidden="true">⌕</span>
        <input name="q" value="<?= e($currentPage === 'products' ? ($search ?? '') : '') ?>" placeholder="Search products..." aria-label="Search products">
        <kbd>⌘ K</kbd>
      </form>
      <div class="topbar-user">
        <span class="status-dot"></span><span class="topbar-user-name"><?= e($user['name']) ?></span>
        <span class="user-avatar small-avatar"><?= e(mb_strtoupper(mb_substr($user['name'], 0, 1))) ?></span>
      </div>
    </header>
    <main class="content">
      <?php foreach ($flashes as $flash): ?>
        <div class="alert alert-<?= e($flash['type'] === 'danger' ? 'danger' : 'success') ?> alert-dismissible fade show" role="alert">
          <?= e($flash['message']) ?><button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
        </div>
      <?php endforeach; ?>
      <?php require $viewFile; ?>
      <footer class="app-footer"><span>© <?= date('Y') ?> Quantico Inventory</span><span>Secure stock operations · <?= e(ucfirst($user['role'])) ?> access</span></footer>
    </main>
  </div>
</div>
<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
<script src="assets/js/app.js"></script>
</body>
</html>

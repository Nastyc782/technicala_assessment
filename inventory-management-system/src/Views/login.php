<?php
use Inventory\Core\Flash;
use function Inventory\csrf_field;
use function Inventory\e;
use function Inventory\url;
$flashes = Flash::consume();
$requestHost = strtolower((string)parse_url('http://' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST));
$clientAddress = (string)($_SERVER['REMOTE_ADDR'] ?? '');
$isLocalDemo = in_array($requestHost, ['localhost', '127.0.0.1', '[::1]'], true)
    && in_array($clientAddress, ['127.0.0.1', '::1'], true);
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f5f6f8"><title>Sign in · Quantico Inventory</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link rel="stylesheet" href="assets/css/app.css">
</head>
<body class="login-page">
  <div class="login-decoration"></div>
  <main class="login-card">
    <a class="brand login-brand" href="<?= e(url(['page' => 'login'])) ?>"><span class="brand-mark">Q</span><span class="brand-name">Quantico<small>INVENTORY</small></span></a>
    <p class="eyebrow">INVENTORY MANAGEMENT</p>
    <h1>Welcome back</h1><p class="login-subtitle">Sign in to manage your products and stock.</p>
    <?php foreach ($flashes as $flash): ?><div class="alert alert-<?= e($flash['type'] === 'danger' ? 'danger' : 'success') ?>"><?= e($flash['message']) ?></div><?php endforeach; ?>
    <form method="post" action="">
      <?= csrf_field() ?><input type="hidden" name="action">
      <label class="form-label" for="email">Email address</label>
      <input class="form-control form-control-lg" id="email" name="email" type="email" autocomplete="username" required maxlength="190" autofocus>
      <label class="form-label mt-3" for="password">Password</label>
      <input class="form-control form-control-lg" id="password" name="password" type="password" autocomplete="current-password" required>
      <button class="btn btn-primary btn-lg w-100 mt-4" type="submit">Sign in <span aria-hidden="true">→</span></button>
    </form>
    <div class="login-security"><span>▣</span> Protected with secure session authentication</div>
    <div class="demo-hint">Local demo account is listed in the project README.</div>
  </main>
</body>
</html>

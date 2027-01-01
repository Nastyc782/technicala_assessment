<?php
declare(strict_types=1);

use Inventory\Core\Auth;
use Inventory\Core\Database;

$projectRoot = realpath(dirname(__DIR__));
if ($projectRoot === false) {
    http_response_code(500);
    exit;
}
define('APP_ROOT', $projectRoot);
require APP_ROOT . '/src/bootstrap.php';
try {
    Auth::requireLogin();
    $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id || $id < 1) {
        http_response_code(404);
        exit;
    }
    $query = Database::connection()->prepare('SELECT image_path FROM products WHERE id = ?');
    $query->execute([$id]);
    $filename = $query->fetchColumn();
    if (!$filename || basename((string)$filename) !== $filename) {
        http_response_code(404);
        exit;
    }
    $config = require APP_ROOT . '/config/app.php';
    $path = $config['upload_directory'] . '/' . $filename;
    if (!is_file($path)) {
        http_response_code(404);
        exit;
    }
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($path);
    if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) {
        http_response_code(415);
        exit;
    }
    header('Content-Type: ' . $mime);
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, max-age=3600');
    header('Content-Length: ' . filesize($path));
    readfile($path);
} catch (Throwable) {
    http_response_code(403);
}

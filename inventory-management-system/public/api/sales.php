<?php
declare(strict_types=1);

use Inventory\Core\Auth;
use Inventory\Core\Database;
use Inventory\Core\ForbiddenException;
use Inventory\Core\Security;
use Inventory\Services\SalesService;

$projectRoot = realpath(dirname(__DIR__, 2));
if ($projectRoot === false) {
    http_response_code(500);
    exit;
}
define('APP_ROOT', $projectRoot);
require APP_ROOT . '/src/bootstrap.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

try {
    $service = new SalesService(Database::connection());
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        if (!Auth::user()) {
            http_response_code(401);
            echo json_encode(['error' => 'Sign in is required.']);
            exit;
        }
        if (!Auth::can('sales')) {
            http_response_code(403);
            echo json_encode(['error' => 'You do not have permission.']);
            exit;
        }
        echo json_encode($service->list(), JSON_THROW_ON_ERROR);
        exit;
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        header('Allow: GET, POST');
        echo json_encode(['error' => 'Method not allowed.']);
        exit;
    }
    if (!Auth::user()) {
        http_response_code(401);
        echo json_encode(['error' => 'Sign in is required.']);
        exit;
    }
    if (!Auth::can('sales')) {
        http_response_code(403);
        echo json_encode(['error' => 'You do not have permission.']);
        exit;
    }
    $body = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($body) || !Security::verifyCsrf($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
        http_response_code(400);
        echo json_encode(['error' => 'Valid JSON and CSRF token are required.']);
        exit;
    }
    $id = $service->create($body['items'] ?? [], (int)Auth::user()['id']);
    http_response_code(201);
    echo json_encode($service->receipt($id), JSON_THROW_ON_ERROR | JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT);
} catch (Throwable $error) {
    http_response_code($error instanceof ForbiddenException ? 403 : ($error instanceof \DomainException ? 422 : 500));
    echo json_encode(['error' => $error instanceof \DomainException ? $error->getMessage() : 'Sale could not be completed.']);
}

<?php
declare(strict_types=1);

use Inventory\Core\Auth;
use Inventory\Core\Database;
use Inventory\Core\ForbiddenException;
use Inventory\Core\Security;
use Inventory\Services\InventoryService;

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
    $service = new InventoryService(Database::connection());
    $method = $_SERVER['REQUEST_METHOD'];
    if ($method === 'GET') {
        if (!Auth::user()) {
            http_response_code(401);
            echo json_encode(['error' => 'Sign in is required.']);
            exit;
        }
        if (!Auth::can('products')) {
            http_response_code(403);
            echo json_encode(['error' => 'You do not have permission.']);
            exit;
        }
        $category = filter_var($_GET['category'] ?? null, FILTER_VALIDATE_INT);
        $rows = $service->products(
            trim((string)($_GET['q'] ?? '')),
            $category && $category > 0 ? $category : null
        );
        http_response_code(200);
        echo json_encode($rows, JSON_THROW_ON_ERROR | JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT);
        exit;
    }
    if (!in_array($method, ['POST', 'PUT', 'DELETE'], true)) {
        http_response_code(405);
        header('Allow: GET, POST, PUT, DELETE');
        echo json_encode(['error' => 'Method not allowed.']);
        exit;
    }
    if (!Auth::user()) {
        http_response_code(401);
        echo json_encode(['error' => 'Sign in is required.']);
        exit;
    }
    if (!Auth::can('products.write')) {
        http_response_code(403);
        echo json_encode(['error' => 'You do not have permission.']);
        exit;
    }
    $payload = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($payload) || !Security::verifyCsrf($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
        http_response_code(400);
        echo json_encode(['error' => 'Valid JSON and CSRF token are required.']);
        exit;
    }
    $id = filter_var($_GET['id'] ?? $payload['id'] ?? null, FILTER_VALIDATE_INT);
    if ($method === 'DELETE') {
        if (!$id) {
            http_response_code(400);
            echo json_encode(['error' => 'A valid product ID is required.']);
            exit;
        }
        $service->archiveProduct($id);
        http_response_code(204);
        exit;
    }
    if ($method === 'PUT' && !$id) {
        http_response_code(400);
        echo json_encode(['error' => 'A valid product ID is required.']);
        exit;
    }
    $productId = $service->saveProduct($payload, (int)Auth::user()['id'], $method === 'PUT' ? $id : null);
    http_response_code($method === 'POST' ? 201 : 200);
    echo json_encode($service->product($productId), JSON_THROW_ON_ERROR | JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT);
} catch (Throwable $error) {
    http_response_code($error instanceof ForbiddenException ? 403 : ($error instanceof \DomainException ? 422 : 500));
    echo json_encode(['error' => $error instanceof \DomainException ? $error->getMessage() : 'Request could not be completed.']);
}

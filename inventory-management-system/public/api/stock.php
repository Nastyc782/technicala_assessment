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
    if (!Auth::user()) {
        http_response_code(401);
        echo json_encode(['error' => 'Sign in is required.']);
        exit;
    }
    if (!Auth::can('stock')) {
        http_response_code(403);
        echo json_encode(['error' => 'You do not have permission.']);
        exit;
    }
    $service = new InventoryService(Database::connection());
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        echo json_encode($service->movements(), JSON_THROW_ON_ERROR);
        exit;
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        header('Allow: GET, POST');
        echo json_encode(['error' => 'Method not allowed.']);
        exit;
    }
    $body = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($body) || !Security::verifyCsrf($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
        http_response_code(400);
        echo json_encode(['error' => 'Valid JSON and CSRF token are required.']);
        exit;
    }
    $productId = filter_var($body['product_id'] ?? null, FILTER_VALIDATE_INT);
    $quantity = filter_var($body['quantity'] ?? null, FILTER_VALIDATE_INT);
    if (!$productId || $quantity === false) {
        http_response_code(422);
        echo json_encode(['error' => 'Valid product ID and whole-number quantity are required.']);
        exit;
    }
    $service->recordMovement(
        $productId,
        (int)Auth::user()['id'],
        (string)($body['movement_type'] ?? ''),
        $quantity,
        trim((string)($body['notes'] ?? ''))
    );
    http_response_code(201);
    echo json_encode(['success' => true]);
} catch (Throwable $error) {
    http_response_code($error instanceof ForbiddenException ? 403 : ($error instanceof \DomainException ? 422 : 500));
    echo json_encode(['error' => $error instanceof \DomainException ? $error->getMessage() : 'Stock movement could not be completed.']);
}

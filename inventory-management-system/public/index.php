<?php
declare(strict_types=1);

use Inventory\App;
use Inventory\Core\ForbiddenException;

$projectRoot = realpath(dirname(__DIR__));
if ($projectRoot === false) {
    http_response_code(500);
    exit('Application root could not be resolved.');
}
define('APP_ROOT', $projectRoot);
require APP_ROOT . '/src/bootstrap.php';
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Permissions-Policy: camera=(), microphone=(), geolocation=()');

try {
    (new App())->handle();
} catch (Throwable $error) {
    error_log(sprintf(
        "[%s] %s: %s in %s:%d\n",
        date(DATE_ATOM),
        $error::class,
        $error->getMessage(),
        $error->getFile(),
        $error->getLine()
    ), 3, APP_ROOT . '/storage/logs/app.log');
    http_response_code($error instanceof ForbiddenException ? 403 : ($error instanceof DomainException ? 404 : 500));
    $message = $error instanceof DomainException
        ? $error->getMessage()
        : 'Something went wrong. Please check the application log.';
    require APP_ROOT . '/src/Views/error.php';
}

<?php
declare(strict_types=1);

use Inventory\Core\Security;

if (!defined('APP_ROOT')) {
    define('APP_ROOT', realpath(dirname(__DIR__)) ?: dirname(__DIR__));
}

spl_autoload_register(static function (string $class): void {
    $prefix = 'Inventory\\';
    if (!str_starts_with($class, $prefix)) {
        return;
    }
    $path = APP_ROOT . '/src/' . str_replace('\\', '/', substr($class, strlen($prefix))) . '.php';
    if (is_file($path)) {
        require $path;
    }
});

require_once __DIR__ . '/helpers.php';
$appConfig = require APP_ROOT . '/config/app.php';
date_default_timezone_set($appConfig['timezone']);
Security::startSession();

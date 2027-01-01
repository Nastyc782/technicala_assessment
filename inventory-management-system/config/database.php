<?php
declare(strict_types=1);

$localFile = __DIR__ . '/database.local.php';
$database = is_file($localFile)
    ? require $localFile
    : require __DIR__ . '/database.example.php';

return $database;

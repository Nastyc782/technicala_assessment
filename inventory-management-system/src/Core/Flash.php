<?php
declare(strict_types=1);

namespace Inventory\Core;

final class Flash
{
    public static function add(string $type, string $message): void
    {
        Security::startSession();
        $_SESSION['flash'][] = ['type' => $type, 'message' => $message];
    }

    public static function consume(): array
    {
        Security::startSession();
        $messages = $_SESSION['flash'] ?? [];
        unset($_SESSION['flash']);
        return $messages;
    }
}

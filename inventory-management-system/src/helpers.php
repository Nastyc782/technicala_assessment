<?php
declare(strict_types=1);

namespace Inventory;

use Inventory\Core\Security;

function e(mixed $value): string
{
    return Security::escape($value);
}

function url(array $query = []): string
{
    return '?' . http_build_query($query);
}

function csrf_field(): string
{
    return '<input type="hidden" name="csrf_token" value="' . e(Security::csrfToken()) . '">';
}

function money(mixed $value): string
{
    return '$' . number_format((float)$value, 2);
}

function is_active_page(string $page, string $current): string
{
    return $page === $current ? ' active' : '';
}

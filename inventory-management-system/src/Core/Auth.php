<?php
declare(strict_types=1);

namespace Inventory\Core;

use Inventory\Core\Database;
use Inventory\Core\ForbiddenException;

final class Auth
{
    private static bool $userResolved = false;
    private static ?array $resolvedUser = null;

    public static function user(): ?array
    {
        Security::startSession();
        if (self::$userResolved) {
            return self::$resolvedUser;
        }
        self::$userResolved = true;
        $sessionUser = $_SESSION['user'] ?? null;
        if (!is_array($sessionUser) || !isset($sessionUser['id'])) {
            return null;
        }
        $statement = Database::connection()->prepare(
            'SELECT id, name, email, role, is_active FROM users WHERE id = ? LIMIT 1'
        );
        $statement->execute([(int)$sessionUser['id']]);
        $user = $statement->fetch();
        if (!$user || !(bool)$user['is_active']) {
            self::logout();
            return null;
        }
        self::$resolvedUser = [
            'id' => (int)$user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'role' => $user['role'],
        ];
        $_SESSION['user'] = self::$resolvedUser;
        return self::$resolvedUser;
    }

    public static function attempt(string $email, string $password): bool
    {
        $statement = Database::connection()->prepare(
            'SELECT id, name, email, password_hash, role, is_active FROM users WHERE email = ? LIMIT 1'
        );
        $statement->execute([mb_strtolower(trim($email))]);
        $user = $statement->fetch();
        if (!$user || !(bool)$user['is_active'] || !password_verify($password, $user['password_hash'])) {
            return false;
        }

        Security::startSession();
        session_regenerate_id(true);
        $_SESSION['user'] = [
            'id' => (int)$user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'role' => $user['role'],
        ];
        self::$userResolved = true;
        self::$resolvedUser = $_SESSION['user'];
        return true;
    }

    public static function logout(): void
    {
        Security::startSession();
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], '', $params['secure'], $params['httponly']);
        }
        session_destroy();
        self::$userResolved = true;
        self::$resolvedUser = null;
    }

    public static function can(string $ability): bool
    {
        $role = self::user()['role'] ?? null;
        $permissions = [
            'admin' => ['dashboard', 'products', 'products.write', 'categories', 'categories.write', 'stock', 'sales', 'reports', 'users'],
            'manager' => ['dashboard', 'products', 'products.write', 'categories', 'categories.write', 'stock', 'sales', 'reports'],
            'clerk' => ['dashboard', 'products', 'sales'],
        ];
        return $role !== null && in_array($ability, $permissions[$role] ?? [], true);
    }

    public static function requireLogin(): void
    {
        if (!self::user()) {
            Security::redirect('?page=login');
        }
    }

    public static function requireAbility(string $ability): void
    {
        self::requireLogin();
        if (!self::can($ability)) {
            throw new ForbiddenException('You do not have permission to access this page.');
        }
    }
}

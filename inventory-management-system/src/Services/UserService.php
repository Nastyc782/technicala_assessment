<?php
declare(strict_types=1);

namespace Inventory\Services;

use DomainException;
use PDO;

final class UserService
{
    public function __construct(private readonly PDO $db)
    {
    }

    public function all(): array
    {
        return $this->db->query(
            'SELECT id, name, email, role, is_active, created_at FROM users ORDER BY name'
        )->fetchAll();
    }

    public function save(array $input): void
    {
        $name = trim((string)($input['name'] ?? ''));
        $email = mb_strtolower(trim((string)($input['email'] ?? '')));
        $password = (string)($input['password'] ?? '');
        $role = (string)($input['role'] ?? '');
        if ($name === '' || mb_strlen($name) > 120) {
            throw new DomainException('Enter a name of 1–120 characters.');
        }
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 190) {
            throw new DomainException('Enter a valid email address.');
        }
        if (!in_array($role, ['admin', 'manager', 'clerk'], true)) {
            throw new DomainException('Select a valid role.');
        }
        if (strlen($password) < 12 || strlen($password) > 200) {
            throw new DomainException('Password must be 12–200 characters long.');
        }
        try {
            $statement = $this->db->prepare(
                'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
            );
            $statement->execute([$name, $email, password_hash($password, PASSWORD_DEFAULT), $role]);
        } catch (\PDOException $error) {
            if ((string)$error->getCode() === '23000') {
                throw new DomainException('An account already uses that email address.', 0, $error);
            }
            throw $error;
        }
    }

    public function update(int $id, array $input, int $currentUserId): void
    {
        $role = (string)($input['role'] ?? '');
        $password = (string)($input['new_password'] ?? '');
        if (!in_array($role, ['admin', 'manager', 'clerk'], true)) {
            throw new DomainException('Select a valid role.');
        }
        if ($id === $currentUserId && $role !== 'admin') {
            throw new DomainException('You cannot remove your own administrator role.');
        }
        if ($password !== '' && (strlen($password) < 12 || strlen($password) > 200)) {
            throw new DomainException('A replacement password must be 12–200 characters long.');
        }
        $query = $this->db->prepare('SELECT id FROM users WHERE id = ?');
        $query->execute([$id]);
        if (!$query->fetchColumn()) {
            throw new DomainException('User not found.');
        }
        if ($password === '') {
            $this->db->prepare('UPDATE users SET role = ? WHERE id = ?')->execute([$role, $id]);
        } else {
            $this->db->prepare('UPDATE users SET role = ?, password_hash = ? WHERE id = ?')
                ->execute([$role, password_hash($password, PASSWORD_DEFAULT), $id]);
        }
    }

    public function setActive(int $id, bool $active, int $currentUserId): void
    {
        if ($id === $currentUserId && !$active) {
            throw new DomainException('You cannot deactivate your own account.');
        }
        $this->db->beginTransaction();
        try {
            $this->db->query(
                "SELECT id FROM users WHERE role = 'admin' AND is_active = 1 ORDER BY id FOR UPDATE"
            )->fetchAll();
            $query = $this->db->prepare('SELECT role, is_active FROM users WHERE id = ? FOR UPDATE');
            $query->execute([$id]);
            $target = $query->fetch();
            if (!$target) {
                throw new DomainException('User not found.');
            }
            if (!(bool)$target['is_active'] && $active) {
                $this->db->prepare('UPDATE users SET is_active = 1 WHERE id = ?')->execute([$id]);
            } elseif ((bool)$target['is_active'] && !$active) {
                if ($target['role'] === 'admin') {
                    $admins = $this->db->prepare(
                        "SELECT COUNT(*) FROM users WHERE role = 'admin' AND is_active = 1 AND id <> ?"
                    );
                    $admins->execute([$id]);
                    if ((int)$admins->fetchColumn() === 0) {
                        throw new DomainException('At least one active administrator must remain.');
                    }
                }
                $this->db->prepare('UPDATE users SET is_active = 0 WHERE id = ?')->execute([$id]);
            } else {
                throw new DomainException('User already has that status.');
            }
            $this->db->commit();
        } catch (\Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $error;
        }
    }
}

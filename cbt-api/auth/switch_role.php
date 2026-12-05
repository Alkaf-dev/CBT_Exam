<?php

declare(strict_types=1);

// Boleh dipakai walau masih wajib ganti password: hanya mengganti role aktif sesi.
define('ALLOW_PENDING_PASSWORD_CHANGE', true);
require __DIR__ . '/../_bootstrap.php';

method('POST');

$user = requireAuth();
$role = (string) input('role', '');

if (!in_array($role, $user['roles'], true)) {
    fail('Anda tidak memiliki role tersebut.', 403);
}

$_SESSION['active_role'] = $role;
$user['role'] = $role;

if ($role !== 'santri') {
    auditLog('role_switch', 'Beralih ke role ' . (ROLE_LABELS[$role] ?? $role), 'user', (int) $user['id']);
}

ok(['user' => publicUser($user), 'profile' => profileFor($user)], 'Sekarang Anda masuk sebagai ' . (ROLE_LABELS[$role] ?? $role) . '.');

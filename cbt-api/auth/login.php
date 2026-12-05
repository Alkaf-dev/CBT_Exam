<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

method('POST');

$identifier = trim((string) input('identifier', input('email', input('username', ''))));
$password = (string) input('password', '');

if ($identifier === '' || $password === '') {
    fail('Email/username dan password wajib diisi.');
}

loginThrottleCheck($identifier);

$stmt = db()->prepare('SELECT * FROM users WHERE (username = ? OR email = ?) AND deleted_at IS NULL LIMIT 1');
$stmt->execute([$identifier, $identifier]);
$user = $stmt->fetch();

if (!$user || !password_verify($password, $user['password_hash'])) {
    loginThrottleFail($identifier);
    fail('Email atau password salah.', 401);
}

loginThrottleReset($identifier);

if ($user['status'] === 'suspended') {
    fail('Akun Anda sedang disuspend.', 403, ['suspended' => true]);
}

session_regenerate_id(true);
$_SESSION['uid'] = (int) $user['id'];
// Mulai dengan role utama; user dengan beberapa role bisa berganti lewat auth/switch_role.php
$_SESSION['active_role'] = $user['role'];
$user['primary_role'] = $user['role'];
$user['roles'] = userRoles((int) $user['id'], (string) $user['role']);

// Password lemah (mis. "123") wajib diganti sebelum aplikasi bisa dipakai — khusus akun staf.
// Santri boleh tetap memakai password awal (123) dan menggantinya sendiri kapan saja.
if (strlen($password) < 6 && $user['roles'] !== ['santri'] && (int) ($user['must_change_password'] ?? 0) === 0) {
    $user['must_change_password'] = 1;
    db()->prepare('UPDATE users SET must_change_password = 1 WHERE id = ?')->execute([(int) $user['id']]);
}

$upd = db()->prepare('UPDATE users SET last_login_at = NOW(), last_active_at = NOW() WHERE id = ?');
$upd->execute([(int) $user['id']]);

if ($user['roles'] !== ['santri']) {
    auditLog('login', 'Login ' . $user['nama_lengkap'] . ' (@' . $user['username'] . ')', 'user', (int) $user['id'], (int) $user['id']);
}

ok(['user' => publicUser($user), 'profile' => profileFor($user)], 'Login berhasil.');

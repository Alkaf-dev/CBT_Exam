<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

// Permintaan reset password: diteruskan ke admin (tanpa email).
method('POST');

$identifier = trim((string) input('identifier', ''));
if ($identifier === '') {
    fail('Username atau email wajib diisi.');
}

// Pakai pembatas yang sama dengan login agar tidak disalahgunakan
loginThrottleCheck('forgot|' . $identifier);
loginThrottleFail('forgot|' . $identifier);

$stmt = db()->prepare('SELECT id, nama_lengkap, username FROM users WHERE (username = ? OR email = ?) AND deleted_at IS NULL LIMIT 1');
$stmt->execute([$identifier, $identifier]);
$user = $stmt->fetch();

if ($user) {
    $pending = db()->prepare("SELECT id FROM password_reset_requests WHERE user_id = ? AND status = 'pending' LIMIT 1");
    $pending->execute([(int) $user['id']]);
    if (!$pending->fetch()) {
        db()->prepare('INSERT INTO password_reset_requests (user_id) VALUES (?)')->execute([(int) $user['id']]);
        auditLog('password_reset_request', 'Permintaan reset password dari ' . $user['nama_lengkap'] . ' (@' . $user['username'] . ')', 'user', (int) $user['id'], (int) $user['id']);
    }
}

// Pesan selalu sama agar tidak bisa dipakai menebak akun yang terdaftar
ok(null, 'Permintaan terkirim. Jika akun terdaftar, admin akan mereset password Anda. Silakan hubungi admin/wali kelas.');

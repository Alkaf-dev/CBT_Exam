<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

method('POST');

$user = requireAuth();

$old = (string) input('old_password', '');
$new = (string) input('new_password', '');

if ($old === '' || $new === '') {
    fail('Password lama dan password baru wajib diisi.');
}
if (strlen($new) < 6) {
    fail('Password baru minimal 6 karakter.');
}
if (!password_verify($old, $user['password_hash'])) {
    fail('Password lama salah.', 400);
}

$stmt = db()->prepare('UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?');
$stmt->execute([password_hash($new, PASSWORD_BCRYPT), (int) $user['id']]);

ok(null, 'Password berhasil diubah.');

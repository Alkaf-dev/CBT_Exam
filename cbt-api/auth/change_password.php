<?php

declare(strict_types=1);

define('ALLOW_PENDING_PASSWORD_CHANGE', true);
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
if ($new === $old) {
    fail('Password baru harus berbeda dari password lama.');
}
if (strcasecmp($new, (string) $user['username']) === 0) {
    fail('Password tidak boleh sama dengan username.');
}

$stmt = db()->prepare('UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = NOW() WHERE id = ?');
$stmt->execute([password_hash($new, PASSWORD_BCRYPT), (int) $user['id']]);
auditLog('password_change', 'Mengganti password sendiri', 'user', (int) $user['id']);

ok(null, 'Password berhasil diubah.');

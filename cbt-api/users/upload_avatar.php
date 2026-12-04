<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

method('POST');

$user = requireAuth();

if (!isset($_FILES['avatar']) || !is_uploaded_file($_FILES['avatar']['tmp_name'])) {
    fail('File avatar tidak ditemukan.');
}

$file = $_FILES['avatar'];
if ($file['error'] !== UPLOAD_ERR_OK) {
    fail('Gagal mengunggah file.', 400);
}
if ($file['size'] > 5 * 1024 * 1024) {
    fail('Ukuran file maksimal 5MB.', 400);
}

$allowed = [
    'image/jpeg' => 'jpg',
    'image/png' => 'png',
    'image/gif' => 'gif',
    'image/webp' => 'webp',
];
$finfo = finfo_open(FILEINFO_MIME_TYPE);
$mime = $finfo ? finfo_file($finfo, $file['tmp_name']) : '';
if ($finfo) {
    finfo_close($finfo);
}
if (!isset($allowed[$mime])) {
    fail('Format gambar tidak didukung.', 400);
}

$dir = __DIR__ . '/../uploads/avatars';
if (!is_dir($dir)) {
    mkdir($dir, 0775, true);
}

$filename = 'avatar_' . $user['id'] . '_' . time() . '.' . $allowed[$mime];
$dest = $dir . '/' . $filename;
if (!move_uploaded_file($file['tmp_name'], $dest)) {
    fail('Gagal menyimpan file.', 500);
}

$url = apiBaseUrl() . '/uploads/avatars/' . $filename;

db()->prepare('UPDATE users SET avatar = ?, updated_at = NOW() WHERE id = ?')->execute([$url, (int) $user['id']]);

ok(['avatar' => $url], 'Avatar diperbarui.');

<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

method('POST');

requireAdmin();

if (!isset($_FILES['image']) || !is_uploaded_file($_FILES['image']['tmp_name'])) {
    fail('File image tidak ditemukan.');
}

$file = $_FILES['image'];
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
    'image/svg+xml' => 'svg',
];
$finfo = finfo_open(FILEINFO_MIME_TYPE);
$mime = $finfo ? finfo_file($finfo, $file['tmp_name']) : '';
if ($finfo) {
    finfo_close($finfo);
}
if (!isset($allowed[$mime])) {
    fail('Format gambar tidak didukung.', 400);
}

$dir = __DIR__ . '/../uploads/images';
if (!is_dir($dir)) {
    mkdir($dir, 0775, true);
}

$filename = 'img_' . time() . '_' . bin2hex(random_bytes(6)) . '.' . $allowed[$mime];
$dest = $dir . '/' . $filename;
if (!move_uploaded_file($file['tmp_name'], $dest)) {
    fail('Gagal menyimpan file.', 500);
}

$url = apiBaseUrl() . '/uploads/images/' . $filename;

ok(['url' => $url], 'Gambar diunggah.');

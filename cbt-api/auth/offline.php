<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

// Dipanggil lewat navigator.sendBeacon saat tab ditutup: tandai user tidak aktif.
method('POST');

$uid = currentUserId();
if ($uid !== null) {
    db()->prepare('UPDATE users SET last_active_at = NULL WHERE id = ?')->execute([$uid]);
}

ok(null, 'OK');

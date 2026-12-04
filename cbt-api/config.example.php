<?php

// Salin file ini menjadi config.php lalu isi sesuai server.
// config.php tidak ikut di-commit (lihat .gitignore).
// Environment variable dengan nama yang sama tetap diutamakan.

return [
    'DB_HOST' => '127.0.0.1',
    'DB_PORT' => '3306',
    'DB_NAME' => 'cbt',
    'DB_USER' => 'root',
    'DB_PASS' => '',
    // 'CORS_ALLOWED_ORIGINS' => 'https://domain-anda.com,http://localhost:5173',
];

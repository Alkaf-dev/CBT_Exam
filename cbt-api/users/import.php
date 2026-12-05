<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

/**
 * Import santri massal.
 * Body: { rows: [{ nama_lengkap, nama_panggilan?, email?, nis, nisn?, kelas?, password? }], dry_run?: bool }
 * dry_run = true hanya memvalidasi tanpa menyimpan.
 */
method('POST');
requireManager();

$rows = input('rows', []);
$dryRun = (bool) input('dry_run', false);
if (!is_array($rows) || empty($rows)) {
    fail('Tidak ada data untuk diimpor.');
}
if (count($rows) > 1000) {
    fail('Maksimal 1000 baris per impor.');
}

$classes = [];
foreach (db()->query('SELECT id, name FROM classes WHERE deleted_at IS NULL')->fetchAll() as $c) {
    $classes[mb_strtolower(trim((string) $c['name']))] = (int) $c['id'];
}

$existsStmt = [
    'username' => db()->prepare('SELECT id FROM users WHERE username = ? LIMIT 1'),
    'email' => db()->prepare('SELECT id FROM users WHERE email = ? LIMIT 1'),
    'nis' => db()->prepare('SELECT id FROM students WHERE nis = ? LIMIT 1'),
];
$exists = function (string $kind, string $value) use ($existsStmt): bool {
    $existsStmt[$kind]->execute([$value]);
    return (bool) $existsStmt[$kind]->fetch();
};

$seen = ['username' => [], 'email' => [], 'nis' => []];
$results = [];
$valid = [];

foreach (array_values($rows) as $i => $row) {
    $line = $i + 2; // baris 1 = judul kolom di Excel
    $get = fn(string $k) => trim((string) (is_array($row) ? ($row[$k] ?? '') : ''));
    $nama = $get('nama_lengkap');
    $nis = $get('nis');
    $email = $get('email');
    $kelas = $get('kelas');
    $errors = [];

    if ($nama === '') {
        $errors[] = 'nama_lengkap kosong';
    }
    if ($nis === '') {
        $errors[] = 'nis kosong';
    }
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $errors[] = 'format email salah';
    }
    $classId = null;
    if ($kelas !== '') {
        $key = mb_strtolower(preg_replace('/^kelas\s+/i', '', $kelas) ?? $kelas);
        $classId = $classes[$key] ?? $classes[mb_strtolower($kelas)] ?? null;
        if ($classId === null) {
            $errors[] = "kelas \"$kelas\" tidak ditemukan";
        }
    }

    $username = $email !== '' ? explode('@', $email)[0] : $nis;
    if ($username !== '' && ($exists('username', $username) || isset($seen['username'][$username]))) {
        $errors[] = "username \"$username\" sudah dipakai";
    }
    if ($email !== '' && ($exists('email', $email) || isset($seen['email'][$email]))) {
        $errors[] = 'email sudah terdaftar';
    }
    if ($nis !== '' && ($exists('nis', $nis) || isset($seen['nis'][$nis]))) {
        $errors[] = 'NIS sudah terdaftar';
    }

    if ($errors) {
        $results[] = ['baris' => $line, 'nama' => $nama, 'status' => 'error', 'pesan' => implode('; ', $errors)];
        continue;
    }

    $seen['username'][$username] = true;
    $seen['nis'][$nis] = true;
    if ($email !== '') {
        $seen['email'][$email] = true;
    }
    $valid[] = [
        'baris' => $line,
        'nama' => $nama,
        'panggilan' => $get('nama_panggilan') ?: null,
        'email' => $email !== '' ? $email : null,
        'username' => $username,
        'nis' => $nis,
        'nisn' => $get('nisn') ?: null,
        'class_id' => $classId,
        'password' => $get('password') !== '' ? $get('password') : DEFAULT_SANTRI_PASSWORD,
    ];
    $results[] = ['baris' => $line, 'nama' => $nama, 'status' => 'ok', 'pesan' => 'Siap diimpor' . ($classId === null ? ' (tanpa kelas)' : '')];
}

$summary = [
    'total' => count($rows),
    'valid' => count($valid),
    'error' => count($rows) - count($valid),
];

if ($dryRun) {
    ok(['summary' => $summary, 'results' => $results], 'Validasi selesai.');
}

if (empty($valid)) {
    fail('Tidak ada baris yang valid untuk diimpor.', 400, ['summary' => $summary, 'results' => $results]);
}

db()->beginTransaction();
try {
    $insUser = db()->prepare("INSERT INTO users (username, email, password_hash, role, nama_lengkap, nama_panggilan, status, must_change_password)
                              VALUES (?, ?, ?, 'santri', ?, ?, 'active', 1)");
    $insStudent = db()->prepare('INSERT INTO students (user_id, class_id, nis, nisn) VALUES (?, ?, ?, ?)');
    $insRole = db()->prepare("INSERT INTO user_roles (user_id, role) VALUES (?, 'santri')");
    foreach ($valid as $v) {
        $insUser->execute([$v['username'], $v['email'], password_hash($v['password'], PASSWORD_BCRYPT), $v['nama'], $v['panggilan']]);
        $newId = (int) db()->lastInsertId();
        $insStudent->execute([$newId, $v['class_id'], $v['nis'], $v['nisn']]);
        $insRole->execute([$newId]);
    }
    db()->commit();
} catch (Throwable $e) {
    db()->rollBack();
    fail('Impor gagal, tidak ada data yang disimpan: ' . $e->getMessage(), 500);
}

foreach ($results as &$r) {
    if ($r['status'] === 'ok') {
        $r['status'] = 'created';
        $r['pesan'] = 'Berhasil dibuat';
    }
}
unset($r);

auditLog('user_import', 'Mengimpor ' . count($valid) . ' santri dari Excel', 'user');
ok(['summary' => $summary, 'results' => $results], count($valid) . ' santri berhasil diimpor.');

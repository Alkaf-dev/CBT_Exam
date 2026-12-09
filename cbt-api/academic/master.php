<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

$user = requireAuth();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method !== 'GET') {
    requireManager();
    handleMasterWrite($method);
}

$subjects = db()->query('SELECT id, kode, name FROM subjects WHERE deleted_at IS NULL ORDER BY name')->fetchAll();
$classes = db()->query('SELECT id, tingkat, name FROM classes WHERE deleted_at IS NULL ORDER BY CAST(tingkat AS UNSIGNED), name')->fetchAll();
$semesters = db()->query('SELECT id, academic_year_id, semester_ke, name, is_active FROM semesters ORDER BY id')->fetchAll();
$academicYears = db()->query('SELECT id, name, is_active FROM academic_years ORDER BY id')->fetchAll();
$teachers = db()->query('SELECT t.id, t.user_id, t.nip, u.nama_lengkap, u.email FROM teachers t JOIN users u ON u.id = t.user_id WHERE u.deleted_at IS NULL AND EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id AND ur.role = \'guru\') ORDER BY u.nama_lengkap')->fetchAll();

ok([
    'subjects' => array_map(fn($s) => [
        'id' => (int) $s['id'],
        'kode' => $s['kode'],
        'name' => $s['name'],
    ], $subjects),
    'classes' => array_map(fn($c) => [
        'id' => (int) $c['id'],
        'tingkat' => $c['tingkat'],
        'name' => $c['name'],
    ], $classes),
    'semesters' => $semesters,
    'academic_years' => $academicYears,
    'teachers' => isStaff($user) ? $teachers : [],
], 'OK');

/**
 * Tambah/ubah/hapus data master. Body: { type: subject|class|academic_year|semester, id?, ...field }
 */
function handleMasterWrite(string $method): never
{
    $type = (string) input('type', '');
    $id = (int) input('id', 0);
    $pdo = db();

    $text = function (string $key, int $max) {
        $v = trim((string) input($key, ''));
        if ($v === '') {
            fail("Kolom $key wajib diisi.");
        }
        if (mb_strlen($v) > $max) {
            fail("Kolom $key maksimal $max karakter.");
        }
        return $v;
    };

    if (($method === 'PUT' || $method === 'DELETE') && $id <= 0) {
        fail('id wajib diisi.');
    }

    try {
        switch ($type) {
            case 'subject':
                if ($method === 'DELETE') {
                    $pdo->prepare('UPDATE subjects SET deleted_at = NOW() WHERE id = ?')->execute([$id]);
                    masterOk(null, 'Mata pelajaran dihapus.');
                }
                $kode = $text('kode', 20);
                $name = $text('name', 100);
                if ($method === 'POST') {
                    $pdo->prepare('INSERT INTO subjects (kode, name) VALUES (?, ?)')->execute([$kode, $name]);
                    masterOk(['id' => (int) $pdo->lastInsertId()], 'Mata pelajaran ditambahkan.');
                }
                $pdo->prepare('UPDATE subjects SET kode = ?, name = ? WHERE id = ?')->execute([$kode, $name, $id]);
                masterOk(null, 'Mata pelajaran diperbarui.');

            case 'class':
                if ($method === 'DELETE') {
                    $used = $pdo->prepare('SELECT COUNT(*) FROM students WHERE class_id = ?');
                    $used->execute([$id]);
                    if ((int) $used->fetchColumn() > 0) {
                        fail('Kelas masih memiliki santri. Pindahkan santri terlebih dahulu.', 409);
                    }
                    $pdo->prepare('UPDATE classes SET deleted_at = NOW() WHERE id = ?')->execute([$id]);
                    masterOk(null, 'Kelas dihapus.');
                }
                $tingkat = $text('tingkat', 10);
                $name = $text('name', 50);
                if ($method === 'POST') {
                    $pdo->prepare('INSERT INTO classes (tingkat, name) VALUES (?, ?)')->execute([$tingkat, $name]);
                    masterOk(['id' => (int) $pdo->lastInsertId()], 'Kelas ditambahkan.');
                }
                $pdo->prepare('UPDATE classes SET tingkat = ?, name = ? WHERE id = ?')->execute([$tingkat, $name, $id]);
                masterOk(null, 'Kelas diperbarui.');

            case 'academic_year':
                if ($method === 'DELETE') {
                    $used = $pdo->prepare('SELECT COUNT(*) FROM semesters WHERE academic_year_id = ?');
                    $used->execute([$id]);
                    if ((int) $used->fetchColumn() > 0) {
                        fail('Tahun ajaran masih memiliki semester. Hapus semesternya terlebih dahulu.', 409);
                    }
                    $pdo->prepare('DELETE FROM academic_years WHERE id = ?')->execute([$id]);
                    masterOk(null, 'Tahun ajaran dihapus.');
                }
                $name = $text('name', 20);
                $active = (int) (bool) input('is_active', 0);
                $pdo->beginTransaction();
                if ($active) {
                    $pdo->exec('UPDATE academic_years SET is_active = 0');
                }
                if ($method === 'POST') {
                    $pdo->prepare('INSERT INTO academic_years (name, is_active) VALUES (?, ?)')->execute([$name, $active]);
                    $newId = (int) $pdo->lastInsertId();
                    $pdo->commit();
                    masterOk(['id' => $newId], 'Tahun ajaran ditambahkan.');
                }
                $pdo->prepare('UPDATE academic_years SET name = ?, is_active = ? WHERE id = ?')->execute([$name, $active, $id]);
                $pdo->commit();
                masterOk(null, 'Tahun ajaran diperbarui.');

            case 'semester':
                if ($method === 'DELETE') {
                    $used = $pdo->prepare('SELECT COUNT(*) FROM exams WHERE semester_id = ? AND deleted_at IS NULL');
                    $used->execute([$id]);
                    if ((int) $used->fetchColumn() > 0) {
                        fail('Semester masih dipakai oleh ujian.', 409);
                    }
                    $pdo->prepare('DELETE FROM semesters WHERE id = ?')->execute([$id]);
                    masterOk(null, 'Semester dihapus.');
                }
                $yearId = (int) input('academic_year_id', 0);
                $name = (string) input('name', '');
                if ($yearId <= 0 || !in_array($name, ['Ganjil', 'Genap'], true)) {
                    fail('Tahun ajaran dan jenis semester (Ganjil/Genap) wajib diisi.');
                }
                $semesterKe = $name === 'Ganjil' ? 1 : 2;
                $active = (int) (bool) input('is_active', 0);
                $pdo->beginTransaction();
                if ($active) {
                    $pdo->exec('UPDATE semesters SET is_active = 0');
                }
                if ($method === 'POST') {
                    $pdo->prepare('INSERT INTO semesters (academic_year_id, semester_ke, name, is_active) VALUES (?, ?, ?, ?)')
                        ->execute([$yearId, $semesterKe, $name, $active]);
                    $newId = (int) $pdo->lastInsertId();
                    $pdo->commit();
                    masterOk(['id' => $newId], 'Semester ditambahkan.');
                }
                $pdo->prepare('UPDATE semesters SET academic_year_id = ?, semester_ke = ?, name = ?, is_active = ? WHERE id = ?')
                    ->execute([$yearId, $semesterKe, $name, $active, $id]);
                $pdo->commit();
                masterOk(null, 'Semester diperbarui.');
        }
    } catch (PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if ($e->getCode() === '23000') {
            fail('Data sudah ada atau masih dipakai data lain.', 409);
        }
        throw $e;
    }

    fail('type tidak valid.', 400);
}

function masterOk(mixed $data, string $message): never
{
    $labels = ['subject' => 'mapel', 'class' => 'kelas', 'academic_year' => 'tahun ajaran', 'semester' => 'semester'];
    $type = (string) input('type', '');
    $name = trim((string) input('name', ''));
    $id = (int) input('id', 0) ?: (int) (is_array($data) ? ($data['id'] ?? 0) : 0);
    auditLog('master_change', $message . ' (' . ($labels[$type] ?? $type) . ($name !== '' ? ": $name" : '') . ')', $type, $id ?: null);
    ok($data, $message);
}


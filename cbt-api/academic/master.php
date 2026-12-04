<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

method('GET');

requireAuth();

$subjects = db()->query('SELECT id, kode, name FROM subjects WHERE deleted_at IS NULL ORDER BY name')->fetchAll();
$classes = db()->query('SELECT id, tingkat, name FROM classes WHERE deleted_at IS NULL ORDER BY tingkat, name')->fetchAll();
$semesters = db()->query('SELECT id, academic_year_id, semester_ke, name, is_active FROM semesters ORDER BY id')->fetchAll();
$academicYears = db()->query('SELECT id, name, is_active FROM academic_years ORDER BY id')->fetchAll();
$teachers = db()->query('SELECT t.id, t.user_id, t.nip, u.nama_lengkap, u.email FROM teachers t JOIN users u ON u.id = t.user_id WHERE u.deleted_at IS NULL ORDER BY u.nama_lengkap')->fetchAll();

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
    'teachers' => $teachers,
], 'OK');

<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

method('GET');

requireAdmin();

$userId = (int) ($_GET['user_id'] ?? 0);
if ($userId <= 0) {
    fail('user_id wajib diisi.');
}

$studentId = studentIdForUser($userId);
if ($studentId === null) {
    ok([], 'OK');
}

$stmt = db()->prepare('SELECT v.*, e.judul AS ujian_judul, s.name AS mapel
                       FROM exam_violations v
                       LEFT JOIN exams e ON e.id = v.exam_id
                       LEFT JOIN subjects s ON s.id = e.subject_id
                       WHERE v.student_id = ?
                       ORDER BY v.created_at DESC');
$stmt->execute([$studentId]);
$rows = $stmt->fetchAll();

$out = [];
foreach ($rows as $r) {
    $out[] = [
        'id' => (int) $r['id'],
        'jenis' => $r['violation_type'],
        'tanggal' => $r['created_at'],
        'ujian' => trim(($r['ujian_judul'] ?? '') . ($r['mapel'] ? ' — ' . $r['mapel'] : '')) ?: null,
        'violation_type' => $r['violation_type'],
        'description' => $r['description'],
        'exam_id' => (int) $r['exam_id'],
        'session_id' => $r['session_id'] !== null ? (int) $r['session_id'] : null,
        'is_resolved' => (int) $r['is_resolved'],
    ];
}

ok($out, 'OK');

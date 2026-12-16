<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';
require __DIR__ . '/_grade.php';

method('POST');

$user = requireAuth();

$sessionId = (int) input('session_id', 0);
if ($sessionId <= 0) {
    fail('session_id wajib diisi.');
}

$sess = db()->prepare('SELECT * FROM exam_sessions WHERE id = ? LIMIT 1');
$sess->execute([$sessionId]);
$session = $sess->fetch();
if (!$session) {
    fail('Sesi tidak ditemukan.', 404);
}

$studentId = (int) $session['student_id'];
$examId = (int) $session['exam_id'];

if ($user['role'] === 'santri' && $studentId !== (int) (studentIdForUser((int) $user['id']) ?? -1)) {
    fail('Forbidden', 403);
}

// Ujian sudah dikirim (mis. santri keluar layar penuh sesudah menekan Submit):
// bukan pelanggaran, jadi jangan catat dan jangan suspend akun.
if ($session['status'] !== 'in_progress') {
    ok(['suspended' => false], 'Ujian sudah dikirim sebelumnya.');
}

// Dipotong sesuai panjang kolom agar catatan pelanggaran tidak gagal tersimpan
$violationType = mb_substr(trim((string) input('violation_type', 'UNKNOWN')) ?: 'UNKNOWN', 0, 50);
$description = mb_substr(trim((string) input('description', '')), 0, 255);

db()->beginTransaction();
try {
    db()->prepare('INSERT INTO exam_violations (session_id, student_id, exam_id, violation_type, description, is_resolved) VALUES (?, ?, ?, ?, ?, 0)')
        ->execute([$sessionId, $studentId, $examId, $violationType, $description]);

    if ($session['status'] === 'in_progress') {
        gradeSession(db(), $sessionId);
    }

    $u = db()->prepare('SELECT user_id FROM students WHERE id = ? LIMIT 1');
    $u->execute([$studentId]);
    $userId = $u->fetchColumn();
    if ($userId !== false) {
        db()->prepare("UPDATE users SET status = 'suspended', updated_at = NOW() WHERE id = ?")->execute([(int) $userId]);
    }

    db()->commit();
} catch (Throwable $e) {
    db()->rollBack();
    fail('Gagal memproses pelanggaran: ' . $e->getMessage(), 500);
}

ok(['suspended' => true], 'Jawaban dikirim dan akun disuspend.');

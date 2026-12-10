<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';
require __DIR__ . '/_grade.php';

method('POST');

$user = requireAuth();
// Lepas kunci file sesi PHP agar penyimpanan jawaban tidak saling antre
session_write_close();

$sessionId = (int) input('session_id', 0);
$questionId = (int) input('question_id', 0);
if ($sessionId <= 0 || $questionId <= 0) {
    fail('session_id dan question_id wajib diisi.');
}

$sess = db()->prepare('SELECT * FROM exam_sessions WHERE id = ? LIMIT 1');
$sess->execute([$sessionId]);
$session = $sess->fetch();
if (!$session) {
    fail('Sesi tidak ditemukan.', 404);
}
if ($session['status'] !== 'in_progress') {
    fail('Sesi sudah selesai.', 400);
}
if ($user['role'] === 'santri' && (int) $session['student_id'] !== (int) (studentIdForUser((int) $user['id']) ?? -1)) {
    fail('Forbidden', 403);
}

$examStmt = db()->prepare('SELECT * FROM exams WHERE id = ? LIMIT 1');
$examStmt->execute([(int) $session['exam_id']]);
$examRow = $examStmt->fetch();
if ($examRow && $user['role'] === 'santri') {
    activateResumeTime($session, $examRow);
}
// Toleransi 60 detik untuk jeda jaringan
if ($examRow && time() > sessionDeadline($session, $examRow) + 60) {
    fail('Waktu ujian sudah habis. Jawaban tidak dapat diubah lagi.', 403);
}

if (!saveAnswer(db(), $sessionId, (int) $session['exam_id'], $questionId, input('selected_option_ids', null), input('answer_text', null))) {
    fail('Soal tidak ditemukan.', 404);
}

ok(null, 'Jawaban disimpan.');

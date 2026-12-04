<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';
require __DIR__ . '/_grade.php';

method('POST');

$user = requireAuth();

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
// Toleransi 60 detik untuk jeda jaringan
if ($examRow && time() > sessionDeadline($session, $examRow) + 60) {
    fail('Waktu ujian sudah habis. Jawaban tidak dapat diubah lagi.', 403);
}

$chk = db()->prepare('SELECT id FROM questions WHERE id = ? AND exam_id = ? LIMIT 1');
$chk->execute([$questionId, (int) $session['exam_id']]);
if (!$chk->fetch()) {
    fail('Soal tidak ditemukan.', 404);
}

$selected = input('selected_option_ids', null);
$selectedJson = null;
if (is_array($selected)) {
    $selectedJson = json_encode(array_values(array_map('intval', $selected)), JSON_UNESCAPED_UNICODE);
} elseif ($selected === '' || $selected === null) {
    $selectedJson = null;
} else {
    $selectedJson = json_encode([(int) $selected], JSON_UNESCAPED_UNICODE);
}

$answerText = input('answer_text', null);
$answerText = ($answerText === null || $answerText === '') ? null : (string) $answerText;

$selectedIds = $selectedJson !== null ? (json_decode($selectedJson, true) ?: []) : [];
$g = gradeQuestion(db(), $questionId, $selectedIds, $answerText);

$existing = db()->prepare('SELECT id FROM exam_answers WHERE session_id = ? AND question_id = ? LIMIT 1');
$existing->execute([$sessionId, $questionId]);
$existingId = $existing->fetchColumn();

if ($existingId !== false) {
    db()->prepare('UPDATE exam_answers SET selected_option_ids = ?, answer_text = ?, poin_diperoleh = ?, is_correct = ?, updated_at = NOW() WHERE id = ?')
        ->execute([$selectedJson, $answerText, $g['poin_diperoleh'], $g['is_correct'], (int) $existingId]);
} else {
    db()->prepare('INSERT INTO exam_answers (session_id, question_id, selected_option_ids, answer_text, poin_diperoleh, is_correct) VALUES (?, ?, ?, ?, ?, ?)')
        ->execute([$sessionId, $questionId, $selectedJson, $answerText, $g['poin_diperoleh'], $g['is_correct']]);
}

ok(null, 'Jawaban disimpan.');

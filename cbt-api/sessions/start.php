<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

method('POST');

$user = requireAuth();

$examId = (int) input('exam_id', 0);
if ($examId <= 0) {
    fail('exam_id wajib diisi.');
}

$exam = db()->prepare('SELECT * FROM exams WHERE id = ? AND deleted_at IS NULL LIMIT 1');
$exam->execute([$examId]);
$examRow = $exam->fetch();
if (!$examRow) {
    fail('Ujian tidak ditemukan.', 404);
}

$studentId = $user['role'] === 'santri' ? studentIdForUser((int) $user['id']) : null;
if ($studentId === null) {
    $sid = (int) input('student_id', 0);
    $studentId = $sid > 0 ? $sid : null;
}
if ($studentId === null) {
    fail('Sesi ujian hanya untuk santri.', 403);
}

$durasiSeconds = (int) $examRow['durasi'] * 60;

$stmt = db()->prepare("SELECT * FROM exam_sessions WHERE exam_id = ? AND student_id = ? AND status = 'in_progress' ORDER BY id DESC LIMIT 1");
$stmt->execute([$examId, $studentId]);
$session = $stmt->fetch();

if (!$session) {
    $submitted = db()->prepare("SELECT * FROM exam_sessions WHERE exam_id = ? AND student_id = ? AND status IN ('submitted','graded','expired') ORDER BY id DESC LIMIT 1");
    $submitted->execute([$examId, $studentId]);
    $done = $submitted->fetch();

    if ($done) {
        ok([
            'session_id' => (int) $done['id'],
            'status' => $done['status'],
            'remaining_seconds' => 0,
            'saved_answers' => (object) [],
        ], 'Sesi sudah selesai.');
    }

    if ($user['role'] === 'santri') {
        $err = examStartError($examRow, $studentId);
        if ($err !== null) {
            fail($err, 403);
        }
    }

    // Kunci baris ujian yang sama dengan penyimpanan soal, agar soal tidak diganti
    // tepat saat sesi pertama dibuat
    db()->beginTransaction();
    try {
        db()->prepare('SELECT id FROM exams WHERE id = ? FOR UPDATE')->execute([$examId]);
        $ins = db()->prepare("INSERT INTO exam_sessions (exam_id, student_id, started_at, remaining_seconds, status) VALUES (?, ?, NOW(), ?, 'in_progress')");
        $ins->execute([$examId, $studentId, $durasiSeconds]);
        $sessionId = (int) db()->lastInsertId();
        db()->commit();
    } catch (Throwable $e) {
        db()->rollBack();
        throw $e;
    }

    $newSess = db()->prepare('SELECT * FROM exam_sessions WHERE id = ? LIMIT 1');
    $newSess->execute([$sessionId]);
    $remainingNew = max(0, sessionDeadline($newSess->fetch() ?: ['started_at' => date('Y-m-d H:i:s')], $examRow) - time());

    ok([
        'session_id' => $sessionId,
        'status' => 'in_progress',
        'remaining_seconds' => $remainingNew,
        'saved_answers' => (object) [],
    ], 'Sesi dimulai.');
}

$sessionId = (int) $session['id'];
// Dibuka lagi oleh pengawas: jatah waktunya mulai dihitung sekarang, saat santri masuk ujian
$resume = (int) ($session['resume_seconds'] ?? 0);
if ($resume > 0 && $user['role'] === 'santri') {
    $newDeadline = max(sessionDeadline($session, $examRow), time()) + $resume;
    $extra = max(0, $newDeadline - sessionBaseDeadline($session, $examRow));
    db()->prepare('UPDATE exam_sessions SET extra_seconds = ?, resume_seconds = 0 WHERE id = ? AND resume_seconds > 0')
        ->execute([$extra, $sessionId]);
    $session['extra_seconds'] = $extra;
}
$remaining = max(0, sessionDeadline($session, $examRow) - time());

$ans = db()->prepare('SELECT question_id, selected_option_ids, answer_text FROM exam_answers WHERE session_id = ?');
$ans->execute([$sessionId]);
$saved = [];
foreach ($ans->fetchAll() as $a) {
    $selected = null;
    if ($a['selected_option_ids'] !== null) {
        $decoded = json_decode((string) $a['selected_option_ids'], true);
        $selected = is_array($decoded) ? array_map('intval', $decoded) : null;
    }
    $saved[(string) $a['question_id']] = [
        'selected_option_ids' => $selected,
        'answer_text' => $a['answer_text'],
    ];
}

ok([
    'session_id' => $sessionId,
    'status' => $session['status'],
    'remaining_seconds' => $remaining,
    'saved_answers' => empty($saved) ? (object) [] : $saved,
], 'Sesi dilanjutkan.');

<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';
require __DIR__ . '/_grade.php';

method('POST');

$user = requireAuth();
// Lepas kunci file sesi PHP lebih awal agar request lain dari santri yang sama tidak tertahan
session_write_close();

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
if ($user['role'] === 'santri' && (int) $session['student_id'] !== (int) (studentIdForUser((int) $user['id']) ?? -1)) {
    fail('Forbidden', 403);
}

// Jawaban terakhir ikut dikirim dalam satu request (bukan satu request per soal),
// supaya submit serentak satu kelas tidak menghabiskan batas koneksi database hosting.
$answers = input('answers', []);
$answers = is_array($answers) ? $answers : [];

$examId = (int) $session['exam_id'];
$canSaveAnswers = false;
if ($answers && $session['status'] === 'in_progress') {
    $examStmt = db()->prepare('SELECT * FROM exams WHERE id = ? LIMIT 1');
    $examStmt->execute([$examId]);
    $examRow = $examStmt->fetch();
    // Toleransi 60 detik untuk jeda jaringan (sama dengan save_answer.php)
    $canSaveAnswers = !$examRow || time() <= sessionDeadline($session, $examRow) + 60;
}

try {
    $summary = inTransactionWithRetry(db(), function (PDO $pdo) use ($sessionId, $examId, $answers, $canSaveAnswers) {
        if ($canSaveAnswers) {
            foreach ($answers as $a) {
                if (!is_array($a)) {
                    continue;
                }
                $qid = (int) ($a['question_id'] ?? 0);
                if ($qid <= 0) {
                    continue;
                }
                saveAnswer($pdo, $sessionId, $examId, $qid, $a['selected_option_ids'] ?? null, $a['answer_text'] ?? null);
            }
        }
        return gradeSession($pdo, $sessionId);
    });
} catch (Throwable $e) {
    error_log('CBT submit error (session ' . $sessionId . '): ' . $e->getMessage());
    fail('Gagal menyimpan ujian ke database. Coba klik Submit lagi.', 500);
}

ok(['session_id' => $sessionId, 'summary' => $summary], 'Jawaban berhasil dikirim.');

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
$examStmt = db()->prepare('SELECT * FROM exams WHERE id = ? LIMIT 1');
$examStmt->execute([$examId]);
$examRow = $examStmt->fetch();

try {
    $summary = inTransactionWithRetry(db(), function (PDO $pdo) use ($sessionId, $examId, $answers, $examRow) {
        // Kunci sesi: tidak bentrok dengan kiriman ganda, koreksi guru, atau pengiriman otomatis
        $lock = $pdo->prepare('SELECT * FROM exam_sessions WHERE id = ? FOR UPDATE');
        $lock->execute([$sessionId]);
        $session = $lock->fetch();
        if (!$session) {
            return null;
        }
        $berjalan = $session['status'] === 'in_progress';
        // Dibuka lagi pengawas (resume_seconds > 0) = jatah waktunya belum mulai, selalu diterima
        $diterima = $berjalan && (!$examRow || (int) ($session['resume_seconds'] ?? 0) > 0
            || time() <= sessionDeadline($session, $examRow) + SUBMIT_LATE_SECONDS);
        // Jangan pernah melaporkan "berhasil" bila ada jawaban yang tidak ikut tersimpan:
        // perangkat santri akan menghapus cadangannya setelah menerima jawaban berhasil.
        if (!$diterima && countUnsavedAnswers($pdo, $sessionId, $answers) > 0) {
            return null;
        }
        if (!$berjalan) {
            // Sudah dikirim sebelumnya: jangan dinilai ulang (nilai esai dari guru tidak boleh berubah)
            return ['sudah_dikirim' => true];
        }
        if ($diterima) {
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

if ($summary === null) {
    fail('Waktu pengiriman sudah lewat. Jawaban masih tersimpan di perangkat ini. Panggil pengawas untuk menekan "Buka lagi" di Pantau Ujian, lalu jawaban terkirim otomatis.', 409);
}

ok(['session_id' => $sessionId, 'summary' => $summary], 'Jawaban berhasil dikirim.');

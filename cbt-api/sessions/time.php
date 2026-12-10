<?php

declare(strict_types=1);

/**
 * Sisa waktu sesi yang sedang dikerjakan santri. Dipanggil berkala oleh halaman ujian
 * agar tambahan waktu dari pengawas langsung terlihat.
 */

require __DIR__ . '/../_bootstrap.php';

method('GET');
$user = requireAuth();

$sessionId = (int) ($_GET['session_id'] ?? 0);
if ($sessionId <= 0) {
    fail('session_id wajib diisi.');
}

$stmt = db()->prepare('SELECT * FROM exam_sessions WHERE id = ? LIMIT 1');
$stmt->execute([$sessionId]);
$session = $stmt->fetch();
if (!$session) {
    fail('Sesi tidak ditemukan.', 404);
}
if ((int) $session['student_id'] !== (int) (studentIdForUser((int) $user['id']) ?? -1)) {
    fail('Forbidden', 403);
}

$exam = db()->prepare('SELECT * FROM exams WHERE id = ? LIMIT 1');
$exam->execute([(int) $session['exam_id']]);
$examRow = $exam->fetch();

ok([
    'status' => $session['status'],
    // Dibuka lagi tetapi santri belum masuk: jatah waktunya belum berjalan
    'remaining_seconds' => (int) ($session['resume_seconds'] ?? 0) > 0
        ? (int) $session['resume_seconds']
        : ($examRow ? max(0, sessionDeadline($session, $examRow) - time()) : 0),
]);

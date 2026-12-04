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
if ($user['role'] === 'santri' && (int) $session['student_id'] !== (int) (studentIdForUser((int) $user['id']) ?? -1)) {
    fail('Forbidden', 403);
}

db()->beginTransaction();
try {
    $summary = gradeSession(db(), $sessionId);
    db()->commit();
} catch (Throwable $e) {
    db()->rollBack();
    fail('Gagal menilai sesi: ' . $e->getMessage(), 500);
}

ok(['session_id' => $sessionId, 'summary' => $summary], 'Jawaban berhasil dikirim.');

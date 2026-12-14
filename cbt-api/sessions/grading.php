<?php

declare(strict_types=1);

/**
 * Koreksi per soal: semua jawaban santri untuk satu soal esai/isian sekaligus.
 * GET  ?exam_id=  -> daftar soal esai/isian beserta jawaban tiap santri
 * POST {exam_id, question_id, grades: [{session_id, poin}]} -> simpan nilai, hitung ulang hasil
 */

require __DIR__ . '/../_bootstrap.php';
require __DIR__ . '/_grade.php';

$user = requireAdmin();
$httpMethod = $_SERVER['REQUEST_METHOD'] ?? 'GET';

// Jawaban "manual" = esai, atau isian tanpa kunci jawaban
const MANUAL_SQL = "(q.tipe = 'esai' OR (q.tipe = 'isian' AND (q.kunci_text IS NULL OR TRIM(q.kunci_text) = '')))";
// Sesi yang bisa dikoreksi: sudah dikumpulkan, atau sudah pernah dikumpulkan lalu dibuka lagi
// tetapi santrinya belum masuk (jawaban & nilainya harus tetap terlihat)
const GRADABLE_SQL = "(s.status IN ('submitted','graded') OR (s.status = 'in_progress' AND s.resume_seconds > 0
    AND EXISTS (SELECT 1 FROM exam_results r WHERE r.session_id = s.id)))";
const ANSWERED_SQL = "(a.answer_text IS NOT NULL AND TRIM(a.answer_text) <> '')";

$examId = (int) ($httpMethod === 'GET' ? ($_GET['exam_id'] ?? 0) : input('exam_id', 0));
if ($examId <= 0) {
    fail('exam_id wajib diisi.');
}
requireExamAccess($user, $examId);

$exam = db()->prepare('SELECT e.*, s.name AS mapel FROM exams e LEFT JOIN subjects s ON s.id = e.subject_id WHERE e.id = ? AND e.deleted_at IS NULL LIMIT 1');
$exam->execute([$examId]);
$examRow = $exam->fetch();
if (!$examRow) {
    fail('Ujian tidak ditemukan.', 404);
}

if ($httpMethod === 'GET') {
    // Sesi yang waktunya habis tetapi belum dikirim santri ikut masuk daftar koreksi
    finalizeExpiredSessions(db());
    $qs = db()->prepare("SELECT q.*, " . MANUAL_SQL . " AS manual FROM questions q
        WHERE q.exam_id = ? AND q.tipe IN ('esai','isian') ORDER BY q.urutan, q.id");
    $qs->execute([$examId]);

    $ans = db()->prepare("SELECT a.session_id, a.question_id, a.answer_text, a.poin_diperoleh, a.is_correct, a.graded_by,
            st.nis, u.nama_lengkap, c.name AS kelas
        FROM exam_answers a
        JOIN exam_sessions s ON s.id = a.session_id AND " . GRADABLE_SQL . "
        JOIN students st ON st.id = s.student_id
        JOIN users u ON u.id = st.user_id
        LEFT JOIN classes c ON c.id = st.class_id
        WHERE s.exam_id = ? AND a.question_id = ?
        ORDER BY " . ANSWERED_SQL . " DESC, CAST(c.tingkat AS UNSIGNED), c.name, u.nama_lengkap");

    $out = [];
    foreach ($qs->fetchAll() as $q) {
        $ans->execute([$examId, (int) $q['id']]);
        $manual = (bool) $q['manual'];
        $rows = [];
        $belum = 0;
        foreach ($ans->fetchAll() as $a) {
            $terjawab = $a['answer_text'] !== null && trim((string) $a['answer_text']) !== '';
            $dinilai = !$manual || !$terjawab || $a['graded_by'] !== null;
            if (!$dinilai) {
                $belum++;
            }
            $rows[] = [
                'session_id' => (int) $a['session_id'],
                'nama' => $a['nama_lengkap'],
                'nis' => $a['nis'],
                'kelas' => $a['kelas'],
                'jawaban' => $a['answer_text'],
                'terjawab' => $terjawab,
                'poin' => (float) $a['poin_diperoleh'],
                'dinilai' => $dinilai,
            ];
        }
        $out[] = [
            'id' => (int) $q['id'],
            'urutan' => (int) $q['urutan'],
            'tipe' => $q['tipe'],
            'pertanyaan' => $q['pertanyaan'],
            'gambar' => $q['gambar'],
            'kunci' => $q['kunci_text'],
            'max_poin' => (float) $q['poin'],
            'manual' => $manual,
            'belum_dinilai' => $belum,
            'jawaban' => $rows,
        ];
    }

    ok([
        'exam' => [
            'id' => (int) $examRow['id'],
            'judul' => $examRow['judul'],
            'mapel' => $examRow['mapel'],
            'tipe' => $examRow['tipe'],
            // Mapel IT: ada nilai praktek (diisi di halaman koreksi)
            'praktek' => examHasPraktek(db(), (int) $examRow['id']),
        ],
        'soal' => $out,
    ]);
}

method('POST');

$questionId = (int) input('question_id', 0);
$q = db()->prepare("SELECT * FROM questions WHERE id = ? AND exam_id = ? AND tipe IN ('esai','isian') LIMIT 1");
$q->execute([$questionId, $examId]);
$question = $q->fetch();
if (!$question) {
    fail('Soal tidak ditemukan.', 404);
}
$grades = input('grades', []);
if (!is_array($grades) || $grades === []) {
    fail('grades wajib diisi.');
}
$maxP = (float) $question['poin'];

$pending = db()->prepare("SELECT COUNT(*) FROM exam_answers a JOIN questions q ON q.id = a.question_id
    WHERE a.session_id = ? AND a.graded_by IS NULL AND " . MANUAL_SQL . " AND " . ANSWERED_SQL);
$upd = db()->prepare('UPDATE exam_answers SET poin_diperoleh = ?, is_correct = ?, graded_by = ? WHERE session_id = ? AND question_id = ?');
$sessChk = db()->prepare("SELECT s.id FROM exam_sessions s WHERE s.id = ? AND s.exam_id = ? AND " . GRADABLE_SQL . " LIMIT 1");

$saved = 0;
db()->beginTransaction();
try {
    foreach ($grades as $g) {
        $sid = (int) ($g['session_id'] ?? 0);
        if ($sid <= 0 || !isset($g['poin']) || !is_numeric($g['poin'])) {
            continue;
        }
        $sessChk->execute([$sid, $examId]);
        if (!$sessChk->fetchColumn()) {
            continue;
        }
        $poin = round(max(0.0, min($maxP, (float) $g['poin'])), 2);
        $isCorrect = $maxP > 0 && $poin >= $maxP ? 1 : ($poin <= 0 ? 0 : null);
        $upd->execute([$poin, $isCorrect, (int) $user['id'], $sid, $questionId]);

        $pending->execute([$sid]);
        recomputeResult(db(), $sid, (int) $pending->fetchColumn() === 0);
        $saved++;
    }
    db()->commit();
} catch (Throwable $e) {
    db()->rollBack();
    fail('Gagal menyimpan nilai: ' . $e->getMessage(), 500);
}

auditLog('grade_update', 'Mengoreksi soal #' . $questionId . ' ujian #' . $examId . ' untuk ' . $saved . ' santri', 'exam', $examId);
ok(['tersimpan' => $saved], 'Nilai tersimpan.');

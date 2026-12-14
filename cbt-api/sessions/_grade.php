<?php

declare(strict_types=1);

/**
 * Toleransi (detik) kiriman akhir setelah batas waktu: di jaringan padat satu percobaan kirim bisa
 * memakan puluhan detik, dan jawaban yang dibawanya tidak boleh hilang.
 */
const SUBMIT_LATE_SECONDS = 600;

function gradeQuestion(PDO $pdo, int $questionId, array $selectedOptionIds, ?string $answerText): array
{
    $stmt = $pdo->prepare('SELECT * FROM questions WHERE id = ? LIMIT 1');
    $stmt->execute([$questionId]);
    $q = $stmt->fetch();
    if (!$q) {
        return ['is_correct' => null, 'poin_diperoleh' => 0.0, 'answered' => false];
    }

    $poin = (float) $q['poin'];
    $tipe = $q['tipe'];

    if ($tipe === 'pg' || $tipe === 'pg-kompleks') {
        $opts = $pdo->prepare('SELECT id, is_correct FROM question_options WHERE question_id = ?');
        $opts->execute([$questionId]);
        $correct = array_map(fn($o) => (int) $o['id'], array_filter($opts->fetchAll(), fn($o) => (int) $o['is_correct'] === 1));

        $selected = array_map('intval', $selectedOptionIds);
        $answered = !empty($selected);
        sort($selected);
        sort($correct);

        $isCorrect = $answered && $selected === $correct;
        return [
            'is_correct' => $isCorrect ? 1 : 0,
            'poin_diperoleh' => $isCorrect ? $poin : 0.0,
            'answered' => $answered,
        ];
    }

    if ($tipe === 'isian') {
        $answered = $answerText !== null && trim($answerText) !== '';
        $kunci = $q['kunci_text'];
        if ($kunci === null || trim((string) $kunci) === '') {
            return ['is_correct' => null, 'poin_diperoleh' => 0.0, 'answered' => $answered];
        }
        $norm = fn(string $s) => mb_strtolower(trim(preg_replace('/\s+/u', ' ', $s) ?? $s));
        $isCorrect = $answered && $norm((string) $answerText) === $norm((string) $kunci);
        return [
            'is_correct' => $isCorrect ? 1 : 0,
            'poin_diperoleh' => $isCorrect ? $poin : 0.0,
            'answered' => $answered,
        ];
    }

    $answered = $answerText !== null && trim($answerText) !== '';
    return ['is_correct' => null, 'poin_diperoleh' => 0.0, 'answered' => $answered];
}

/**
 * Simpan (insert/update) satu jawaban beserta nilai otomatisnya. Soal harus milik ujian sesi ini.
 * Mengembalikan false bila soal tidak ditemukan pada ujian tersebut.
 */
function saveAnswer(PDO $pdo, int $sessionId, int $examId, int $questionId, mixed $selected, mixed $answerText): bool
{
    $chk = $pdo->prepare('SELECT q.id, a.id AS answer_id, a.selected_option_ids, a.answer_text, a.poin_diperoleh
                          FROM questions q LEFT JOIN exam_answers a ON a.question_id = q.id AND a.session_id = ?
                          WHERE q.id = ? AND q.exam_id = ? LIMIT 1');
    $chk->execute([$sessionId, $questionId, $examId]);
    $old = $chk->fetch();
    if (!$old) {
        return false;
    }

    $selectedIds = answerOptionIds($selected);
    $selectedJson = ($selected === '' || $selected === null) ? null : json_encode($selectedIds);
    $answerText = ($answerText === null || $answerText === '') ? null : (string) $answerText;

    // Jawaban sama persis dengan yang tersimpan: jangan sentuh, agar nilai dari guru tetap utuh
    if ($old['answer_id'] !== null
        && answerOptionIds(json_decode((string) ($old['selected_option_ids'] ?? ''), true)) === $selectedIds
        && (string) ($old['answer_text'] ?? '') === (string) $answerText) {
        return true;
    }

    $g = gradeQuestion($pdo, $questionId, $selectedIds, $answerText);
    if ($g['answered'] && $g['is_correct'] === null && $old['answer_id'] !== null) {
        // Essai yang diubah santri: poin lama dipertahankan sementara, tetapi graded_by dikosongkan
        // sehingga muncul lagi sebagai "belum dinilai" di Koreksi
        $g['poin_diperoleh'] = (float) $old['poin_diperoleh'];
    }

    // Satu query atomik (unique key session_id + question_id) agar tidak bentrok dengan request lain
    $pdo->prepare('INSERT INTO exam_answers (session_id, question_id, selected_option_ids, answer_text, poin_diperoleh, is_correct)
                   VALUES (?, ?, ?, ?, ?, ?)
                   ON DUPLICATE KEY UPDATE selected_option_ids = VALUES(selected_option_ids), answer_text = VALUES(answer_text),
                       poin_diperoleh = VALUES(poin_diperoleh), is_correct = VALUES(is_correct), graded_by = NULL, updated_at = NOW()')
        ->execute([$sessionId, $questionId, $selectedJson, $answerText, $g['poin_diperoleh'], $g['is_correct']]);
    return true;
}

/** Daftar id opsi yang dipilih, terurut (urutan klik tidak berpengaruh). */
function answerOptionIds(mixed $selected): array
{
    $ids = array_map('intval', is_array($selected) ? array_values($selected) : (($selected === null || $selected === '') ? [] : [$selected]));
    sort($ids);
    return $ids;
}

/**
 * Jumlah jawaban kiriman santri yang isinya berbeda dari yang tersimpan di server.
 * Jawaban kosong diabaikan. 0 = semua jawaban santri sudah aman di server.
 */
function countUnsavedAnswers(PDO $pdo, int $sessionId, array $answers): int
{
    $stmt = $pdo->prepare('SELECT question_id, selected_option_ids, answer_text FROM exam_answers WHERE session_id = ?');
    $stmt->execute([$sessionId]);
    $saved = [];
    foreach ($stmt->fetchAll() as $r) {
        $saved[(int) $r['question_id']] = $r;
    }
    $unsaved = 0;
    foreach ($answers as $a) {
        if (!is_array($a) || (int) ($a['question_id'] ?? 0) <= 0) {
            continue;
        }
        $sel = answerOptionIds($a['selected_option_ids'] ?? null);
        $text = (string) ($a['answer_text'] ?? '');
        if (!$sel && trim($text) === '') {
            continue;
        }
        $db = $saved[(int) $a['question_id']] ?? null;
        $dbSel = $db !== null ? answerOptionIds(json_decode((string) ($db['selected_option_ids'] ?? ''), true)) : [];
        if ($db === null || $sel !== $dbSel || $text !== (string) ($db['answer_text'] ?? '')) {
            $unsaved++;
        }
    }
    return $unsaved;
}

/**
 * Jalankan $fn di dalam transaksi; ulangi bila terjadi deadlock / lock wait timeout
 * (bisa terjadi saat banyak santri submit bersamaan).
 */
function inTransactionWithRetry(PDO $pdo, callable $fn, int $maxAttempts = 3): mixed
{
    for ($attempt = 1; ; $attempt++) {
        $pdo->beginTransaction();
        try {
            $result = $fn($pdo);
            $pdo->commit();
            return $result;
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            $code = $e instanceof PDOException ? (int) ($e->errorInfo[1] ?? 0) : 0;
            if (!in_array($code, [1213, 1205], true) || $attempt >= $maxAttempts) {
                throw $e;
            }
            usleep(random_int(100000, 400000) * $attempt);
        }
    }
}

/** Kode mapel yang memakai nilai praktek (dijumlahkan dengan poin Pilgan & Essai). */
const PRAKTEK_SUBJECT_CODES = ['IT'];

/** Apakah ujian ini memakai nilai praktek (mapel IT)? */
function examHasPraktek(PDO $pdo, int $examId): bool
{
    $stmt = $pdo->prepare('SELECT UPPER(TRIM(s.kode)) FROM exams e JOIN subjects s ON s.id = e.subject_id WHERE e.id = ? LIMIT 1');
    $stmt->execute([$examId]);
    return in_array((string) $stmt->fetchColumn(), PRAKTEK_SUBJECT_CODES, true);
}

/**
 * Poin praktek santri & poin maksimal praktek ujian: [diperoleh, maksimal].
 * [0, 0] bila ujian bukan mapel praktek.
 */
function praktekPoin(PDO $pdo, int $sessionId, int $examId): array
{
    if (!examHasPraktek($pdo, $examId)) {
        return [0.0, 0.0];
    }
    $mx = $pdo->prepare('SELECT poin_praktek_maks FROM exams WHERE id = ? LIMIT 1');
    $mx->execute([$examId]);
    $max = (float) ($mx->fetchColumn() ?: 0);
    $pr = $pdo->prepare('SELECT poin_praktek FROM exam_results WHERE session_id = ? LIMIT 1');
    $pr->execute([$sessionId]);
    $poin = (float) ($pr->fetchColumn() ?: 0);
    return [min($poin, $max), $max];
}

function gradeSession(PDO $pdo, int $sessionId): array
{
    $sess = $pdo->prepare('SELECT * FROM exam_sessions WHERE id = ? LIMIT 1');
    $sess->execute([$sessionId]);
    $session = $sess->fetch();
    if (!$session) {
        return [];
    }

    $examId = (int) $session['exam_id'];
    $studentId = (int) $session['student_id'];

    $exam = $pdo->prepare('SELECT * FROM exams WHERE id = ? LIMIT 1');
    $exam->execute([$examId]);
    $examRow = $exam->fetch() ?: [];

    $questions = $pdo->prepare('SELECT id, poin FROM questions WHERE exam_id = ? ORDER BY urutan, id');
    $questions->execute([$examId]);
    $questionList = $questions->fetchAll();

    $answers = $pdo->prepare('SELECT * FROM exam_answers WHERE session_id = ?');
    $answers->execute([$sessionId]);
    $answerRows = $answers->fetchAll();
    $byQuestion = [];
    foreach ($answerRows as $a) {
        $byQuestion[(int) $a['question_id']] = $a;
    }

    $totalPoin = 0.0;
    $maxPoin = 0.0;
    $jumlahBenar = 0;
    $jumlahSalah = 0;
    $jumlahKosong = 0;
    $sudahDikoreksi = false;
    $perluKoreksi = false;

    $updAns = $pdo->prepare('UPDATE exam_answers SET poin_diperoleh = ?, is_correct = ? WHERE id = ?');
    $upsertAns = $pdo->prepare('INSERT INTO exam_answers (session_id, question_id, selected_option_ids, answer_text, poin_diperoleh, is_correct)
                                VALUES (?, ?, NULL, NULL, ?, ?)
                                ON DUPLICATE KEY UPDATE id = id');

    foreach ($questionList as $q) {
        $qid = (int) $q['id'];
        $poin = (float) $q['poin'];
        $maxPoin += $poin;

        $ans = $byQuestion[$qid] ?? null;
        if ($ans === null) {
            $jumlahKosong++;
            $upsertAns->execute([$sessionId, $qid, 0.0, 0]);
            continue;
        }

        $selected = [];
        if ($ans['selected_option_ids'] !== null) {
            $decoded = json_decode((string) $ans['selected_option_ids'], true);
            if (is_array($decoded)) {
                $selected = array_map('intval', $decoded);
            }
        }

        $g = gradeQuestion($pdo, $qid, $selected, $ans['answer_text']);
        if ($ans['graded_by'] !== null) {
            // Sudah dinilai guru (termasuk Pilgan yang poinnya diubah manual): jangan ditimpa
            $g['poin_diperoleh'] = (float) $ans['poin_diperoleh'];
            $g['is_correct'] = $ans['is_correct'] !== null ? (int) $ans['is_correct'] : null;
            $sudahDikoreksi = true;
        } elseif ($g['answered'] && $g['is_correct'] === null) {
            // Dinilai manual tetapi belum dikoreksi (lagi): pertahankan poin yang ada
            $g['poin_diperoleh'] = min($poin, (float) $ans['poin_diperoleh']);
            $perluKoreksi = true;
        }
        if (!$g['answered']) {
            $jumlahKosong++;
        } elseif ($g['is_correct'] === 1) {
            $jumlahBenar++;
        } elseif ($g['is_correct'] === 0) {
            $jumlahSalah++;
        }

        $totalPoin += $g['poin_diperoleh'];
        $updAns->execute([$g['poin_diperoleh'], $g['is_correct'], (int) $ans['id']]);
    }

    $kkm = (float) ($examRow['kkm'] ?? 75);
    // Mapel praktek (IT): nilai = poin Pilgan + poin Essai + poin Praktek
    [$praktek, $maxPraktek] = praktekPoin($pdo, $sessionId, $examId);
    $totalPoin += $praktek;
    $maxPoin += $maxPraktek;
    // Nilai = jumlah poin yang diperoleh (poin per soal ditetapkan guru), bukan persentase jumlah soal.
    // Ketuntasan tetap dibandingkan dengan KKM (skala 0-100) memakai persentase poin.
    $nilai = round($totalPoin, 2);
    $status = nilaiStatus($totalPoin, $maxPoin, $kkm);

    // Dibuka lagi tanpa mengubah jawaban yang sudah dikoreksi: koreksinya tetap dianggap selesai
    $pdo->prepare("UPDATE exam_sessions SET status = ?, submitted_at = COALESCE(submitted_at, NOW()) WHERE id = ? AND status = 'in_progress'")
        ->execute([$sudahDikoreksi && !$perluKoreksi ? 'graded' : 'submitted', $sessionId]);

    $existing = $pdo->prepare('SELECT id FROM exam_results WHERE session_id = ? LIMIT 1');
    $existing->execute([$sessionId]);
    $resultId = $existing->fetchColumn();

    if ($resultId !== false) {
        $pdo->prepare('UPDATE exam_results SET total_poin = ?, max_poin = ?, nilai = ?, kkm = ?, jumlah_benar = ?, jumlah_salah = ?, jumlah_kosong = ?, status = ?, updated_at = NOW() WHERE id = ?')
            ->execute([$totalPoin, $maxPoin, $nilai, $kkm, $jumlahBenar, $jumlahSalah, $jumlahKosong, $status, (int) $resultId]);
    } else {
        $pdo->prepare('INSERT INTO exam_results (session_id, exam_id, student_id, total_poin, max_poin, nilai, kkm, jumlah_benar, jumlah_salah, jumlah_kosong, status, published_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())')
            ->execute([$sessionId, $examId, $studentId, $totalPoin, $maxPoin, $nilai, $kkm, $jumlahBenar, $jumlahSalah, $jumlahKosong, $status]);
    }

    return [
        'total_poin' => $totalPoin,
        'max_poin' => $maxPoin,
        'nilai' => $nilai,
        'kkm' => $kkm,
        'jumlah_benar' => $jumlahBenar,
        'jumlah_salah' => $jumlahSalah,
        'jumlah_kosong' => $jumlahKosong,
        'status' => $status,
    ];
}

/**
 * Hitung ulang hasil satu sesi dari poin jawaban. $markGraded=false: status sesi
 * dibiarkan (dipakai koreksi per soal saat masih ada jawaban manual yang belum dinilai).
 */
function recomputeResult(PDO $pdo, int $sessionId, bool $markGraded = true): void
{
    $sess = $pdo->prepare('SELECT * FROM exam_sessions WHERE id = ? LIMIT 1');
    $sess->execute([$sessionId]);
    $session = $sess->fetch();
    if (!$session) {
        return;
    }
    $examId = (int) $session['exam_id'];

    $totalPoin = (float) $pdo->query("SELECT COALESCE(SUM(poin_diperoleh),0) FROM exam_answers WHERE session_id = $sessionId")->fetchColumn();
    $maxPoin = (float) $pdo->query("SELECT COALESCE(SUM(poin),0) FROM questions WHERE exam_id = $examId")->fetchColumn();

    $jumlahBenar = (int) $pdo->query("SELECT COUNT(*) FROM exam_answers WHERE session_id = $sessionId AND is_correct = 1")->fetchColumn();
    $jumlahSalah = (int) $pdo->query("SELECT COUNT(*) FROM exam_answers a JOIN questions q ON q.id = a.question_id
        WHERE a.session_id = $sessionId AND a.is_correct = 0
        AND ((a.selected_option_ids IS NOT NULL AND a.selected_option_ids != '[]' AND a.selected_option_ids != '') OR (a.answer_text IS NOT NULL AND a.answer_text != ''))")->fetchColumn();
    $totalQ = (int) $pdo->query("SELECT COUNT(*) FROM questions WHERE exam_id = $examId")->fetchColumn();
    $answeredQ = (int) $pdo->query("SELECT COUNT(*) FROM exam_answers WHERE session_id = $sessionId AND ((selected_option_ids IS NOT NULL AND selected_option_ids != '[]' AND selected_option_ids != '') OR (answer_text IS NOT NULL AND answer_text != ''))")->fetchColumn();
    $jumlahKosong = max(0, $totalQ - $answeredQ);

    $exam = $pdo->prepare('SELECT kkm FROM exams WHERE id = ? LIMIT 1');
    $exam->execute([$examId]);
    $kkm = (float) ($exam->fetchColumn() ?: 75);
    // Mapel praktek (IT): nilai = poin Pilgan + poin Essai + poin Praktek
    [$praktek, $maxPraktek] = praktekPoin($pdo, $sessionId, $examId);
    $totalPoin += $praktek;
    $maxPoin += $maxPraktek;
    // Nilai = jumlah poin yang diperoleh; ketuntasan memakai persentase poin terhadap KKM
    $nilai = round($totalPoin, 2);
    $status = nilaiStatus($totalPoin, $maxPoin, $kkm);

    $existing = $pdo->prepare('SELECT id FROM exam_results WHERE session_id = ? LIMIT 1');
    $existing->execute([$sessionId]);
    $rid = $existing->fetchColumn();

    if ($rid !== false) {
        $pdo->prepare('UPDATE exam_results SET total_poin = ?, max_poin = ?, nilai = ?, kkm = ?, jumlah_benar = ?, jumlah_salah = ?, jumlah_kosong = ?, status = ?, updated_at = NOW() WHERE id = ?')
            ->execute([$totalPoin, $maxPoin, $nilai, $kkm, $jumlahBenar, $jumlahSalah, $jumlahKosong, $status, (int) $rid]);
    } else {
        $pdo->prepare('INSERT INTO exam_results (session_id, exam_id, student_id, total_poin, max_poin, nilai, kkm, jumlah_benar, jumlah_salah, jumlah_kosong, status, published_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())')
            ->execute([$sessionId, $examId, (int) $session['student_id'], $totalPoin, $maxPoin, $nilai, $kkm, $jumlahBenar, $jumlahSalah, $jumlahKosong, $status]);
    }

    if ($markGraded) {
        // Sesi yang sedang dibuka lagi tidak boleh tertutup karena guru menyimpan nilai
        $pdo->prepare("UPDATE exam_sessions SET status = 'graded' WHERE id = ? AND status <> 'in_progress'")->execute([$sessionId]);
    }
}

/**
 * Ubah poin per soal dan sesuaikan nilai santri (dijalankan di dalam transaksi).
 * Poin jawaban diubah sebanding: benar penuh tetap penuh, salah tetap 0, dan essai 8/10 menjadi 16/20.
 * Isi jawaban dan tanda koreksi guru tidak disentuh.
 *
 * @param array $items [{question_id, poin}]
 */
function updateQuestionPoints(PDO $pdo, int $examId, array $items): array
{
    // Kunci dulu sebelum membaca apa pun: santri yang sedang mengumpulkan tidak memakai poin campuran
    $pdo->prepare('SELECT id FROM exams WHERE id = ? FOR UPDATE')->execute([$examId]);
    $pdo->prepare('SELECT id FROM exam_sessions WHERE exam_id = ? FOR UPDATE')->execute([$examId]);

    $qs = $pdo->prepare('SELECT id, tipe, kunci_text, poin FROM questions WHERE exam_id = ? ORDER BY urutan, id');
    $qs->execute([$examId]);
    $soal = [];
    foreach ($qs->fetchAll() as $i => $q) {
        $soal[(int) $q['id']] = $q + ['nomor' => $i + 1];
    }

    $ubah = [];
    foreach ($items as $it) {
        $qid = is_array($it) ? (int) ($it['question_id'] ?? 0) : 0;
        if (!isset($soal[$qid])) {
            throw new InvalidArgumentException('Soal tidak ditemukan pada ujian ini. Muat ulang halaman lalu coba lagi.');
        }
        $baru = is_numeric($it['poin'] ?? null) ? round((float) $it['poin'], 2) : -1.0;
        if ($baru === (float) $soal[$qid]['poin']) {
            continue;
        }
        // Poin 0 akan menghilangkan nilai koreksi guru (tidak bisa dikembalikan), jadi ditolak
        if ($baru <= 0 || $baru > 999.99) {
            throw new InvalidArgumentException("Poin soal nomor {$soal[$qid]['nomor']} harus lebih dari 0 dan paling banyak 999,99.");
        }
        $ubah[$qid] = $baru;
    }
    if (!$ubah) {
        return ['soal_diubah' => 0, 'santri_dihitung_ulang' => 0, 'rincian' => ''];
    }

    $updSoal = $pdo->prepare('UPDATE questions SET poin = ? WHERE id = ?');
    $sebanding = $pdo->prepare('UPDATE exam_answers SET poin_diperoleh = LEAST(999.99, ROUND(poin_diperoleh * ? / ?, 2)) WHERE question_id = ? AND poin_diperoleh <> 0');
    $dariNol = $pdo->prepare('UPDATE exam_answers SET poin_diperoleh = ? WHERE question_id = ? AND is_correct = 1');
    $koreksiUlang = $pdo->prepare('UPDATE exam_answers SET graded_by = NULL, is_correct = NULL WHERE question_id = ? AND answer_text IS NOT NULL AND TRIM(answer_text) <> \'\'');
    $rincian = [];
    foreach ($ubah as $qid => $baru) {
        $q = $soal[$qid];
        $lama = (float) $q['poin'];
        $updSoal->execute([$baru, $qid]);
        if ($lama > 0) {
            $sebanding->execute([$baru, $lama, $qid]);
        } elseif ($q['tipe'] === 'esai' || ($q['tipe'] === 'isian' && trim((string) $q['kunci_text']) === '')) {
            // Tadinya 0 poin sehingga belum pernah punya nilai: masuk lagi ke daftar koreksi
            $koreksiUlang->execute([$qid]);
        } else {
            $dariNol->execute([$baru, $qid]);
        }
        $rincian[] = "no. {$q['nomor']}: " . $lama . ' jadi ' . $baru;
    }

    // Hanya yang sudah punya hasil; santri yang masih mengerjakan dinilai dengan poin baru saat mengumpulkan
    $res = $pdo->prepare('SELECT session_id FROM exam_results WHERE exam_id = ?');
    $res->execute([$examId]);
    $sesi = $res->fetchAll(PDO::FETCH_COLUMN);
    foreach ($sesi as $sid) {
        recomputeResult($pdo, (int) $sid, false);
    }
    return ['soal_diubah' => count($ubah), 'santri_dihitung_ulang' => count($sesi), 'rincian' => implode(', ', $rincian)];
}

/**
 * Kirim & nilai otomatis sesi yang waktunya sudah habis tetapi belum dikirim santri
 * (tab ditutup, HP mati, koneksi putus), memakai jawaban yang sudah tersimpan di server.
 * Diberi jeda $graceSeconds setelah batas waktu agar pengiriman dari perangkat santri
 * (yang membawa jawaban terakhir) didahulukan. Dijalankan paling sering sekali per menit.
 */
function finalizeExpiredSessions(PDO $pdo, int $graceSeconds = SUBMIT_LATE_SECONDS + 60): int
{
    $stamp = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'cbt_finalize_' . hash('sha256', __DIR__) . '.ts';
    if (is_file($stamp) && time() - (int) @filemtime($stamp) < 60) {
        return 0;
    }
    @touch($stamp);

    try {
        $rows = $pdo->query("SELECT s.id, s.started_at, s.extra_seconds, e.durasi, e.tanggal, e.jam_mulai, e.jam_selesai
                             FROM exam_sessions s JOIN exams e ON e.id = s.exam_id
                             WHERE s.status = 'in_progress' AND s.resume_seconds = 0")->fetchAll();
    } catch (Throwable $e) {
        error_log('CBT finalize query error: ' . $e->getMessage());
        return 0;
    }

    $done = 0;
    foreach ($rows as $r) {
        $deadline = sessionDeadline($r, $r);
        if (time() < $deadline + $graceSeconds) {
            continue;
        }
        try {
            inTransactionWithRetry($pdo, function (PDO $pdo) use ($r, $deadline) {
                // Kunci sesi & pastikan belum dikirim oleh santri di saat yang sama
                $lock = $pdo->prepare("SELECT status FROM exam_sessions WHERE id = ? FOR UPDATE");
                $lock->execute([(int) $r['id']]);
                if ($lock->fetchColumn() !== 'in_progress') {
                    return;
                }
                // Waktu kirim dicatat = batas waktu ujian, bukan saat dinilai otomatis
                $pdo->prepare('UPDATE exam_sessions SET submitted_at = ? WHERE id = ? AND submitted_at IS NULL')
                    ->execute([date('Y-m-d H:i:s', $deadline), (int) $r['id']]);
                gradeSession($pdo, (int) $r['id']);
            });
            $done++;
        } catch (Throwable $e) {
            error_log('CBT finalize session ' . $r['id'] . ' error: ' . $e->getMessage());
        }
    }
    if ($done > 0) {
        error_log("CBT: $done sesi yang waktunya habis dikirim otomatis");
    }
    return $done;
}

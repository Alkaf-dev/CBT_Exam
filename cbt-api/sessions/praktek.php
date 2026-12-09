<?php

declare(strict_types=1);

/**
 * Nilai praktek untuk ujian mapel IT.
 * Nilai akhir = poin Pilgan (PG & PG kompleks) + poin Essai (esai & isian) + poin Praktek.
 *
 * GET  ?exam_id=     → poin maksimal praktek + rincian nilai semua peserta
 * PUT  { exam_id, poin_praktek_maks?, nilai?: [{ session_id, poin_praktek|null }] }
 */

require __DIR__ . '/../_bootstrap.php';
require __DIR__ . '/_grade.php';

$user = requireAdmin();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

$examId = (int) input('exam_id', $_GET['exam_id'] ?? 0);
if ($examId <= 0) {
    fail('exam_id wajib diisi.');
}
requireExamAccess($user, $examId);
if (!examHasPraktek(db(), $examId)) {
    fail('Nilai praktek hanya untuk ujian mapel IT.', 400);
}

/** Rincian nilai peserta: poin Pilgan, Essai, Praktek, dan total. */
function praktekRows(int $examId): array
{
    $stmt = db()->prepare("SELECT r.session_id, r.student_id, r.poin_praktek, r.nilai, r.max_poin, r.status,
                                  u.nama_lengkap AS nama_santri, st.nis, c.name AS kelas, sess.status AS session_status,
                                  COALESCE((SELECT SUM(a.poin_diperoleh) FROM exam_answers a JOIN questions q ON q.id = a.question_id
                                             WHERE a.session_id = r.session_id AND q.tipe IN ('pg','pg-kompleks')), 0) AS poin_pilgan,
                                  COALESCE((SELECT SUM(a.poin_diperoleh) FROM exam_answers a JOIN questions q ON q.id = a.question_id
                                             WHERE a.session_id = r.session_id AND q.tipe IN ('esai','isian')), 0) AS poin_essai
                           FROM exam_results r
                           JOIN students st ON st.id = r.student_id
                           JOIN users u ON u.id = st.user_id
                           LEFT JOIN classes c ON c.id = st.class_id
                           JOIN exam_sessions sess ON sess.id = r.session_id
                           WHERE r.exam_id = ?
                           ORDER BY CAST(c.tingkat AS UNSIGNED), c.name, u.nama_lengkap");
    $stmt->execute([$examId]);
    return array_map(fn($r) => [
        'session_id' => (int) $r['session_id'],
        'student_id' => (int) $r['student_id'],
        'nama_santri' => $r['nama_santri'],
        'nis' => $r['nis'],
        'kelas' => $r['kelas'],
        'session_status' => $r['session_status'],
        'poin_pilgan' => (float) $r['poin_pilgan'],
        'poin_essai' => (float) $r['poin_essai'],
        'poin_praktek' => $r['poin_praktek'] !== null ? (float) $r['poin_praktek'] : null,
        'nilai' => (float) $r['nilai'],
        'max_poin' => (float) $r['max_poin'],
        'status' => $r['status'],
    ], $stmt->fetchAll());
}

function praktekSummary(int $examId): array
{
    $ex = db()->prepare("SELECT poin_praktek_maks,
                                COALESCE((SELECT SUM(poin) FROM questions WHERE exam_id = e.id AND tipe IN ('pg','pg-kompleks')), 0) AS maks_pilgan,
                                COALESCE((SELECT SUM(poin) FROM questions WHERE exam_id = e.id AND tipe IN ('esai','isian')), 0) AS maks_essai,
                                EXISTS (SELECT 1 FROM questions q WHERE q.exam_id = e.id
                                        AND (q.tipe = 'esai' OR (q.tipe = 'isian' AND (q.kunci_text IS NULL OR TRIM(q.kunci_text) = '')))) AS ada_soal_manual
                         FROM exams e WHERE e.id = ? LIMIT 1");
    $ex->execute([$examId]);
    $e = $ex->fetch() ?: [];
    return [
        'poin_praktek_maks' => (float) ($e['poin_praktek_maks'] ?? 0),
        'maks_pilgan' => (float) ($e['maks_pilgan'] ?? 0),
        'maks_essai' => (float) ($e['maks_essai'] ?? 0),
        // Ada soal yang harus dikoreksi manual (esai / isian tanpa kunci)
        'ada_soal_manual' => (bool) ($e['ada_soal_manual'] ?? false),
        'peserta' => praktekRows($examId),
    ];
}

if ($method === 'GET') {
    ok(praktekSummary($examId));
}

if ($method === 'PUT' || $method === 'POST' || $method === 'PATCH') {
    $maxInput = input('poin_praktek_maks');
    $nilai = input('nilai', []);
    $nilai = is_array($nilai) ? $nilai : [];

    try {
        inTransactionWithRetry(db(), function (PDO $pdo) use ($examId, $maxInput, $nilai) {
            if ($maxInput !== null && $maxInput !== '') {
                $max = (float) $maxInput;
                if ($max < 0 || $max > 1000) {
                    throw new InvalidArgumentException('Poin maksimal praktek harus antara 0 dan 1000.');
                }
                $pdo->prepare('UPDATE exams SET poin_praktek_maks = ?, updated_at = NOW() WHERE id = ?')->execute([$max, $examId]);
            }
            $mx = $pdo->prepare('SELECT poin_praktek_maks FROM exams WHERE id = ?');
            $mx->execute([$examId]);
            $max = (float) $mx->fetchColumn();

            $upd = $pdo->prepare('UPDATE exam_results SET poin_praktek = ? WHERE session_id = ? AND exam_id = ?');
            foreach ($nilai as $n) {
                if (!is_array($n) || (int) ($n['session_id'] ?? 0) <= 0) {
                    continue;
                }
                $raw = $n['poin_praktek'] ?? null;
                $poin = ($raw === null || $raw === '') ? null : (float) $raw;
                if ($poin !== null && ($poin < 0 || $poin > $max)) {
                    throw new InvalidArgumentException("Nilai praktek harus antara 0 dan $max (poin maksimal praktek).");
                }
                $upd->execute([$poin, (int) $n['session_id'], $examId]);
            }

            // Hitung ulang nilai semua peserta (poin maksimal praktek ikut memengaruhi ketuntasan).
            // Status sesi tidak diubah: koreksi esai yang belum selesai tetap terlihat.
            $sess = $pdo->prepare('SELECT session_id FROM exam_results WHERE exam_id = ?');
            $sess->execute([$examId]);
            foreach ($sess->fetchAll(PDO::FETCH_COLUMN) as $sid) {
                recomputeResult($pdo, (int) $sid, false);
            }
        });
    } catch (InvalidArgumentException $e) {
        fail($e->getMessage(), 422);
    } catch (Throwable $e) {
        error_log('CBT praktek error (exam ' . $examId . '): ' . $e->getMessage());
        fail('Gagal menyimpan nilai praktek.', 500);
    }

    auditLog('grade_praktek', 'Mengisi nilai praktek ujian #' . $examId, 'exam', $examId);
    ok(praktekSummary($examId), 'Nilai praktek disimpan.');
}

fail('Method not allowed', 405);

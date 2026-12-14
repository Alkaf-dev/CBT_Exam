<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';
require __DIR__ . '/../sessions/_grade.php';

$user = requireAuth();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

function questionWithOptions(PDO $pdo, array $q): array
{
    $stmt = $pdo->prepare('SELECT id, teks_opsi, gambar, is_correct, urutan FROM question_options WHERE question_id = ? ORDER BY urutan, id');
    $stmt->execute([(int) $q['id']]);
    $options = $stmt->fetchAll();

    $opsi = array_map(fn($o) => $o['teks_opsi'], $options);
    $opsiIds = array_map(fn($o) => (int) $o['id'], $options);

    if ($q['tipe'] === 'pg') {
        $kunci = '';
        foreach ($options as $o) {
            if ((int) $o['is_correct'] === 1) {
                $kunci = $o['teks_opsi'];
                break;
            }
        }
        if ($kunci === '' && $q['kunci_text'] !== null) {
            $kunci = $q['kunci_text'];
        }
    } elseif ($q['tipe'] === 'pg-kompleks') {
        $kunci = array_values(array_map(
            fn($o) => $o['teks_opsi'],
            array_filter($options, fn($o) => (int) $o['is_correct'] === 1)
        ));
    } else {
        $kunci = $q['kunci_text'];
    }

    return [
        'id' => (int) $q['id'],
        'exam_id' => (int) $q['exam_id'],
        'tipe' => $q['tipe'],
        'pertanyaan' => $q['pertanyaan'],
        'gambar' => $q['gambar'],
        'poin' => (float) $q['poin'],
        'urutan' => (int) $q['urutan'],
        'kunci' => $kunci,
        'opsi' => $opsi,
        'opsi_ids' => $opsiIds,
        'options' => array_map(fn($o) => [
            'id' => (int) $o['id'],
            'teks_opsi' => $o['teks_opsi'],
            'gambar' => $o['gambar'],
            'is_correct' => (int) $o['is_correct'],
        ], $options),
    ];
}

if ($method === 'GET') {
    $examId = (int) ($_GET['exam_id'] ?? 0);
    if ($examId <= 0) {
        fail('exam_id wajib diisi.');
    }

    $isStudent = !isStaff($user);
    if (!$isStudent) {
        // Soal lengkap dengan kunci: guru hanya untuk ujian miliknya
        requireExamAccess($user, $examId);
    }
    if ($isStudent) {
        // Santri hanya boleh melihat soal saat ujiannya bisa/sedang dikerjakan
        $sid = studentIdForUser((int) $user['id']) ?? -1;
        $chk = db()->prepare("SELECT id FROM exam_sessions WHERE exam_id = ? AND student_id = ? AND status = 'in_progress' LIMIT 1");
        $chk->execute([$examId, $sid]);
        if (!$chk->fetch()) {
            $ex = db()->prepare('SELECT * FROM exams WHERE id = ? AND deleted_at IS NULL LIMIT 1');
            $ex->execute([$examId]);
            $examRow = $ex->fetch();
            $done = db()->prepare("SELECT id FROM exam_sessions WHERE exam_id = ? AND student_id = ? AND status <> 'in_progress' LIMIT 1");
            $done->execute([$examId, $sid]);
            if (!$examRow || $done->fetch() || examStartError($examRow, $sid) !== null) {
                fail('Soal hanya dapat dibuka saat ujian berlangsung.', 403);
            }
        }
    }

    $stmt = db()->prepare('SELECT * FROM questions WHERE exam_id = ? ORDER BY urutan, id');
    $stmt->execute([$examId]);
    $questions = $stmt->fetchAll();

    $out = array_map(fn($q) => questionWithOptions(db(), $q), $questions);
    if ($isStudent) {
        // Jangan pernah kirim kunci jawaban ke santri
        $out = array_map(function ($q) {
            unset($q['kunci']);
            $q['options'] = array_map(function ($o) {
                unset($o['is_correct']);
                return $o;
            }, $q['options']);
            return $q;
        }, $out);
    }
    ok($out, 'OK');
}

if ($method === 'POST') {
    requireAdmin();

    $examId = (int) input('exam_id', 0);
    if ($examId <= 0) {
        fail('exam_id wajib diisi.');
    }

    $chk = db()->prepare('SELECT id FROM exams WHERE id = ? AND deleted_at IS NULL LIMIT 1');
    $chk->execute([$examId]);
    if (!$chk->fetch()) {
        fail('Ujian tidak ditemukan.', 404);
    }
    requireExamAccess($user, $examId);

    $questions = input('questions', []);
    if (!is_array($questions)) {
        fail('questions harus berupa array.');
    }

    $allowedTipe = ['pg', 'isian', 'pg-kompleks', 'esai'];

    db()->beginTransaction();
    try {
        // Menyimpan ulang soal = hapus & buat ulang seluruh soal beserta jawabannya.
        // Kunci baris ujian (start.php memakai kunci yang sama) lalu tolak bila sudah ada peserta,
        // agar jawaban santri tidak pernah ikut terhapus.
        db()->prepare('SELECT id FROM exams WHERE id = ? FOR UPDATE')->execute([$examId]);
        $adaSesi = db()->prepare('SELECT COUNT(*) FROM exam_sessions WHERE exam_id = ?');
        $adaSesi->execute([$examId]);
        if ((int) $adaSesi->fetchColumn() > 0) {
            db()->rollBack();
            fail('Soal tidak dapat diubah karena sudah ada santri yang mengerjakan ujian ini. Yang masih bisa diubah hanya poin per soal.', 409);
        }

        $oldIds = db()->prepare('SELECT id FROM questions WHERE exam_id = ?');
        $oldIds->execute([$examId]);
        $ids = $oldIds->fetchAll(PDO::FETCH_COLUMN);
        if (!empty($ids)) {
            $in = implode(',', array_map('intval', $ids));
            db()->exec("DELETE FROM question_options WHERE question_id IN ($in)");
            db()->exec("DELETE FROM exam_answers WHERE question_id IN ($in)");
            db()->prepare('DELETE FROM questions WHERE exam_id = ?')->execute([$examId]);
        }

        $insQ = db()->prepare('INSERT INTO questions (exam_id, tipe, pertanyaan, gambar, kunci_text, poin, urutan) VALUES (?, ?, ?, ?, ?, ?, ?)');
        $insO = db()->prepare('INSERT INTO question_options (question_id, teks_opsi, gambar, is_correct, urutan) VALUES (?, ?, ?, ?, ?)');

        $urutan = 0;
        foreach ($questions as $q) {
            $urutan++;
            $tipe = (string) ($q['tipe'] ?? 'pg');
            if (!in_array($tipe, $allowedTipe, true)) {
                $tipe = 'pg';
            }

            $pertanyaan = trim((string) ($q['pertanyaan'] ?? ''));
            if ($pertanyaan === '') {
                $pertanyaan = 'Pertanyaan Tanpa Judul';
            }

            $opsi = $q['opsi'] ?? [];
            if (!is_array($opsi)) {
                $opsi = [];
            }
            $opsi = array_values(array_map(fn($o) => (string) $o, $opsi));

            $kunci = $q['kunci'] ?? null;
            $kunciText = null;
            $correctTexts = [];
            if ($tipe === 'pg') {
                $kunciText = is_string($kunci) ? $kunci : null;
                $correctTexts = [$kunciText];
            } elseif ($tipe === 'pg-kompleks') {
                if (is_array($kunci)) {
                    $correctTexts = array_map(fn($k) => (string) $k, $kunci);
                } elseif (is_string($kunci) && $kunci !== '') {
                    $correctTexts = [$kunci];
                }
                $kunciText = json_encode(array_values($correctTexts), JSON_UNESCAPED_UNICODE);
            } else {
                $kunciText = is_string($kunci) ? $kunci : (is_array($kunci) ? json_encode($kunci, JSON_UNESCAPED_UNICODE) : null);
            }

            $poin = (float) ($q['poin'] ?? 1);

            $insQ->execute([
                $examId,
                $tipe,
                $pertanyaan,
                (isset($q['gambar']) && $q['gambar'] !== '') ? (string) $q['gambar'] : null,
                $kunciText,
                $poin,
                (int) ($q['urutan'] ?? $urutan),
            ]);
            $questionId = (int) db()->lastInsertId();

            if (in_array($tipe, ['pg', 'pg-kompleks'], true)) {
                $oi = 0;
                foreach ($opsi as $teks) {
                    $oi++;
                    $isCorrect = in_array($teks, $correctTexts, true) ? 1 : 0;
                    $insO->execute([$questionId, $teks, null, $isCorrect, $oi]);
                }
            }
        }

        db()->commit();
        // Simpan otomatis bisa sering terjadi: catat paling banyak sekali per 10 menit per ujian & user
        $recent = db()->prepare("SELECT COUNT(*) FROM audit_logs WHERE action = 'questions_save' AND user_id = ? AND target_id = ? AND created_at >= NOW() - INTERVAL 10 MINUTE");
        $recent->execute([(int) $user['id'], $examId]);
        if ((int) $recent->fetchColumn() === 0) {
            auditLog('questions_save', 'Menyimpan ' . count($questions) . ' soal untuk ujian #' . $examId, 'exam', $examId);
        }
        ok(null, 'Soal berhasil disimpan.');
    } catch (Throwable $e) {
        db()->rollBack();
        fail('Gagal menyimpan soal: ' . $e->getMessage(), 500);
    }
}

// Ubah poin saja: { exam_id, poin: [{ question_id, poin }] }. Boleh walau ujian sudah dikerjakan:
// soal & jawaban tidak disentuh, nilai santri menyesuaikan poin baru.
if ($method === 'PUT' || $method === 'PATCH') {
    requireAdmin();
    $examId = (int) input('exam_id', 0);
    if ($examId <= 0) {
        fail('exam_id wajib diisi.');
    }
    $chk = db()->prepare('SELECT id FROM exams WHERE id = ? AND deleted_at IS NULL LIMIT 1');
    $chk->execute([$examId]);
    if (!$chk->fetch()) {
        fail('Ujian tidak ditemukan.', 404);
    }
    requireExamAccess($user, $examId);
    $poinBaru = input('poin', []);
    if (!is_array($poinBaru) || $poinBaru === []) {
        fail('poin wajib diisi.');
    }

    try {
        $hasil = inTransactionWithRetry(db(), fn(PDO $pdo) => updateQuestionPoints($pdo, $examId, $poinBaru));
    } catch (InvalidArgumentException $e) {
        fail($e->getMessage(), 422);
    } catch (Throwable $e) {
        error_log('CBT ubah poin error (exam ' . $examId . '): ' . $e->getMessage());
        fail('Gagal mengubah poin soal. Poin dan nilai belum berubah, coba lagi.', 500);
    }
    if ($hasil['soal_diubah'] > 0) {
        auditLog('questions_points', 'Mengubah poin ' . $hasil['soal_diubah'] . ' soal ujian #' . $examId . ' (' . $hasil['rincian'] . '), nilai '
            . $hasil['santri_dihitung_ulang'] . ' santri dihitung ulang', 'exam', $examId);
    }
    unset($hasil['rincian']);
    ok($hasil, 'Poin soal diperbarui.');
}

if ($method === 'DELETE') {
    requireAdmin();
    $id = (int) ($_GET['id'] ?? input('id', 0));
    if ($id <= 0) {
        fail('id wajib diisi.');
    }
    $qe = db()->prepare('SELECT exam_id FROM questions WHERE id = ? LIMIT 1');
    $qe->execute([$id]);
    $qExamId = (int) $qe->fetchColumn();
    requireExamAccess($user, $qExamId);
    $adaSesi = db()->prepare('SELECT COUNT(*) FROM exam_sessions WHERE exam_id = ?');
    $adaSesi->execute([$qExamId]);
    if ((int) $adaSesi->fetchColumn() > 0) {
        fail('Soal tidak dapat dihapus karena sudah ada santri yang mengerjakan ujian ini.', 409);
    }
    db()->beginTransaction();
    try {
        db()->prepare('DELETE FROM question_options WHERE question_id = ?')->execute([$id]);
        db()->prepare('DELETE FROM exam_answers WHERE question_id = ?')->execute([$id]);
        db()->prepare('DELETE FROM questions WHERE id = ?')->execute([$id]);
        db()->commit();
    } catch (Throwable $e) {
        db()->rollBack();
        fail('Gagal menghapus soal.', 500);
    }
    auditLog('question_delete', 'Menghapus soal', 'question');
    ok(null, 'Soal dihapus.');
}

fail('Method not allowed', 405);

<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';
require __DIR__ . '/_grade.php';

$user = requireAuth();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

function resultListSql(string $where): string
{
    return "SELECT r.*, e.judul, e.tipe, e.tanggal, e.durasi, s.name AS mapel, s.kode,
                   sem.name AS semester,
                   st.nis, st.nisn, st.class_id, c.name AS kelas,
                   u.id AS user_id, u.nama_lengkap AS nama_santri, u.nama_panggilan, u.username, u.email AS email_santri, u.avatar,
                   sess.started_at, sess.submitted_at, sess.status AS session_status
            FROM exam_results r
            JOIN exams e ON e.id = r.exam_id
            LEFT JOIN subjects s ON s.id = e.subject_id
            LEFT JOIN semesters sem ON sem.id = e.semester_id
            JOIN students st ON st.id = r.student_id
            LEFT JOIN classes c ON c.id = st.class_id
            JOIN users u ON u.id = st.user_id
            JOIN exam_sessions sess ON sess.id = r.session_id
            WHERE e.deleted_at IS NULL $where
            ORDER BY r.created_at DESC, r.id DESC";
}

function mapResultRow(array $r): array
{
    return [
        'id' => (int) $r['id'],
        'session_id' => (int) $r['session_id'],
        'exam_id' => (int) $r['exam_id'],
        'student_id' => (int) $r['student_id'],
        'user_id' => (int) $r['user_id'],
        'nis' => $r['nis'],
        'nisn' => $r['nisn'],
        'nama_santri' => $r['nama_santri'],
        'nama_panggilan' => $r['nama_panggilan'],
        'username' => $r['username'],
        'email' => $r['email_santri'],
        'kelas' => $r['kelas'],
        'class_id' => $r['class_id'] !== null ? (int) $r['class_id'] : null,
        'judul' => $r['judul'],
        'tipe' => $r['tipe'],
        'tanggal' => $r['tanggal'],
        'mapel' => $r['mapel'],
        'kode' => $r['kode'],
        'semester' => $r['semester'],
        'total_poin' => (float) $r['total_poin'],
        'max_poin' => (float) $r['max_poin'],
        'nilai' => (float) $r['nilai'],
        'kkm' => (float) $r['kkm'],
        'jumlah_benar' => (int) $r['jumlah_benar'],
        'jumlah_salah' => (int) $r['jumlah_salah'],
        'jumlah_kosong' => (int) $r['jumlah_kosong'],
        'status' => $r['status'],
        'session_status' => $r['session_status'],
        'started_at' => $r['started_at'],
        'submitted_at' => $r['submitted_at'],
        'published_at' => $r['published_at'] ?? null,
    ];
}

if ($method === 'GET') {
    $sessionId = isset($_GET['session_id']) ? (int) $_GET['session_id'] : 0;

    if ($sessionId > 0) {
        $sess = db()->prepare('SELECT * FROM exam_sessions WHERE id = ? LIMIT 1');
        $sess->execute([$sessionId]);
        $session = $sess->fetch();
        if (!$session) {
            fail('Sesi tidak ditemukan.', 404);
        }

        if ($user['role'] === 'santri' && (int) $session['student_id'] !== (int) (studentIdForUser((int) $user['id']) ?? -1)) {
            fail('Forbidden', 403);
        }
        if (isStaff($user)) {
            requireExamAccess($user, (int) $session['exam_id']);
        }
        // Pembahasan & kunci baru boleh dilihat santri setelah ujiannya selesai
        if ($user['role'] === 'santri' && $session['status'] === 'in_progress') {
            fail('Hasil belum tersedia: ujian masih berlangsung.', 403);
        }

        $examId = (int) $session['exam_id'];
        $studentId = (int) $session['student_id'];

        $summary = null;
        $rq = db()->prepare(resultListSql('AND r.session_id = ?'));
        $rq->execute([$sessionId]);
        $row = $rq->fetch();
        if ($row) {
            $summary = mapResultRow($row);
        } else {
            $exam = db()->prepare('SELECT * FROM exams WHERE id = ? LIMIT 1');
            $exam->execute([$examId]);
            $e = $exam->fetch() ?: [];
            $summary = [
                'session_id' => $sessionId,
                'exam_id' => $examId,
                'student_id' => $studentId,
                'judul' => $e['judul'] ?? null,
                'tipe' => $e['tipe'] ?? null,
                'kkm' => (float) ($e['kkm'] ?? 75),
            ];
        }

        $studentRow = db()->prepare('SELECT st.*, c.name AS kelas, u.nama_lengkap, u.nama_panggilan FROM students st LEFT JOIN classes c ON c.id = st.class_id JOIN users u ON u.id = st.user_id WHERE st.id = ? LIMIT 1');
        $studentRow->execute([$studentId]);
        $sr = $studentRow->fetch() ?: [];

        $summary['nama_santri'] = $summary['nama_santri'] ?? ($sr['nama_lengkap'] ?? null);
        $summary['nis'] = $summary['nis'] ?? ($sr['nis'] ?? null);
        $summary['kelas'] = $summary['kelas'] ?? ($sr['kelas'] ?? null);
        $summary['nama_panggilan'] = $summary['nama_panggilan'] ?? ($sr['nama_panggilan'] ?? null);

        $q = db()->prepare('SELECT * FROM questions WHERE exam_id = ? ORDER BY urutan, id');
        $q->execute([$examId]);
        $questions = $q->fetchAll();

        $a = db()->prepare('SELECT * FROM exam_answers WHERE session_id = ?');
        $a->execute([$sessionId]);
        $answersByQ = [];
        foreach ($a->fetchAll() as $ans) {
            $answersByQ[(int) $ans['question_id']] = $ans;
        }

        $answers = [];
        foreach ($questions as $qRow) {
            $qid = (int) $qRow['id'];

            $o = db()->prepare('SELECT id, teks_opsi, gambar, is_correct, urutan FROM question_options WHERE question_id = ? ORDER BY urutan, id');
            $o->execute([$qid]);
            $options = array_map(fn($x) => [
                'id' => (int) $x['id'],
                'teks_opsi' => $x['teks_opsi'],
                'gambar' => $x['gambar'],
                'is_correct' => (int) $x['is_correct'],
            ], $o->fetchAll());

            $ans = $answersByQ[$qid] ?? null;
            $selected = [];
            if ($ans && $ans['selected_option_ids'] !== null) {
                $decoded = json_decode((string) $ans['selected_option_ids'], true);
                if (is_array($decoded)) {
                    $selected = array_map('intval', $decoded);
                }
            }

            $answers[] = [
                'question_id' => $qid,
                'exam_id' => $examId,
                'tipe' => $qRow['tipe'],
                'pertanyaan' => $qRow['pertanyaan'],
                'gambar' => $qRow['gambar'],
                'kunci' => $qRow['kunci_text'],
                'max_poin' => (float) $qRow['poin'],
                'poin' => (float) $qRow['poin'],
                'urutan' => (int) $qRow['urutan'],
                'options' => $options,
                'selected_option_ids' => $selected,
                'answer_text' => $ans['answer_text'] ?? null,
                'poin_diperoleh' => $ans !== null ? (float) $ans['poin_diperoleh'] : 0.0,
                'is_correct' => $ans['is_correct'] ?? null,
                'catatan_guru' => $ans['catatan_guru'] ?? null,
                'graded_by' => $ans['graded_by'] ?? null,
            ];
        }

        ok(['summary' => $summary, 'answers' => $answers], 'OK');
    }

    $where = '';
    $params = [];
    if (isset($_GET['exam_id']) && (int) $_GET['exam_id'] > 0) {
        $where = 'AND r.exam_id = ?';
        $params[] = (int) $_GET['exam_id'];
    }
    if (isset($_GET['student_id']) && (int) $_GET['student_id'] > 0) {
        $where = ($where === '' ? '' : $where) . ' AND r.student_id = ?';
        $params[] = (int) $_GET['student_id'];
    }

    if ($user['role'] === 'guru') {
        $where .= ' AND e.created_by = ?';
        $params[] = (int) $user['id'];
    }
    if ($user['role'] === 'santri') {
        $own = studentIdForUser((int) $user['id']);
        $where = ($where === '' ? '' : $where) . ' AND r.student_id = ?';
        $params[] = $own ?? -1;
    }

    $stmt = db()->prepare(resultListSql($where));
    $stmt->execute($params);
    $rows = array_map('mapResultRow', $stmt->fetchAll());
    ok($rows, 'OK');
}

if ($method === 'PUT' || $method === 'PATCH' || $method === 'POST') {
    requireAdmin();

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
    requireExamAccess($user, (int) $session['exam_id']);

    $grades = input('grades', []);
    if (!is_array($grades)) {
        fail('grades harus berupa array.');
    }

    db()->beginTransaction();
    try {
        $upd = db()->prepare('UPDATE exam_answers SET poin_diperoleh = ?, is_correct = ?, graded_by = ? WHERE session_id = ? AND question_id = ?');
        $poinMax = db()->prepare('SELECT poin FROM questions WHERE id = ? LIMIT 1');

        foreach ($grades as $g) {
            $qid = (int) ($g['question_id'] ?? 0);
            if ($qid <= 0) {
                continue;
            }
            $poinDiperoleh = (float) ($g['poin_diperoleh'] ?? 0);
            $poinMax->execute([$qid]);
            $maxP = (float) ($poinMax->fetchColumn() ?: 0);
            $isCorrect = null;
            if ($maxP > 0) {
                if ($poinDiperoleh >= $maxP) {
                    $isCorrect = 1;
                } elseif ($poinDiperoleh <= 0) {
                    $isCorrect = 0;
                }
            }
            $existing = db()->prepare('SELECT id, is_correct FROM exam_answers WHERE session_id = ? AND question_id = ? LIMIT 1');
            $existing->execute([$sessionId, $qid]);
            $row = $existing->fetch();
            $finalIsCorrect = $row && $row['is_correct'] !== null ? (int) $row['is_correct'] : $isCorrect;
            if ($isCorrect !== null) {
                $finalIsCorrect = $isCorrect;
            }
            $upd->execute([$poinDiperoleh, $finalIsCorrect, (int) $user['id'], $sessionId, $qid]);
        }

        recomputeResult(db(), $sessionId);
        db()->commit();
    } catch (Throwable $e) {
        db()->rollBack();
        fail('Gagal menyimpan nilai: ' . $e->getMessage(), 500);
    }

    auditLog('grade_update', 'Mengoreksi nilai sesi #' . $sessionId, 'session', $sessionId);
    ok(null, 'Nilai diperbarui.');
}

fail('Method not allowed', 405);

function recomputeResult(PDO $pdo, int $sessionId): void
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

    $pdo->prepare("UPDATE exam_sessions SET status = 'graded' WHERE id = ?")->execute([$sessionId]);
}

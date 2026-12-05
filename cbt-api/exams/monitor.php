<?php

declare(strict_types=1);

/**
 * Pemantauan ujian berlangsung: semua santri di kelas tujuan beserta status pengerjaannya.
 * Staf dengan akses ke ujian (guru hanya ujian miliknya).
 */

require __DIR__ . '/../_bootstrap.php';

$user = requireAdmin();
$httpMethod = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($httpMethod === 'POST') {
    // Tindakan pengawas untuk satu santri: tambah waktu / buka lagi sesi yang sudah dikumpulkan
    $examId = (int) input('exam_id', 0);
    $studentId = (int) input('student_id', 0);
    $action = (string) input('action', '');
    $menit = (int) input('menit', 0);
    if ($examId <= 0 || $studentId <= 0) {
        fail('exam_id dan student_id wajib diisi.');
    }
    if ($menit < 1 || $menit > 180) {
        fail('Tambahan waktu harus 1–180 menit.');
    }
    requireExamAccess($user, $examId);

    $ex = db()->prepare('SELECT * FROM exams WHERE id = ? AND deleted_at IS NULL LIMIT 1');
    $ex->execute([$examId]);
    $exam = $ex->fetch();
    if (!$exam) {
        fail('Ujian tidak ditemukan.', 404);
    }
    if ($exam['status'] !== 'aktif') {
        fail('Ujian ini sudah ditutup. Ubah statusnya menjadi aktif lewat Jadwal terlebih dahulu.', 409);
    }
    $st = db()->prepare('SELECT st.id, u.id AS user_id, u.nama_lengkap, u.status FROM students st JOIN users u ON u.id = st.user_id WHERE st.id = ? LIMIT 1');
    $st->execute([$studentId]);
    $student = $st->fetch();
    if (!$student) {
        fail('Santri tidak ditemukan.', 404);
    }

    db()->beginTransaction();
    try {
        $ss = db()->prepare('SELECT * FROM exam_sessions WHERE exam_id = ? AND student_id = ? ORDER BY id DESC LIMIT 1 FOR UPDATE');
        $ss->execute([$examId, $studentId]);
        $session = $ss->fetch();
        if (!$session) {
            fail('Santri ini belum memulai ujian.', 409);
        }
        $sid = (int) $session['id'];
        $now = time();

        if ($action === 'add_time') {
            if ($session['status'] !== 'in_progress') {
                fail('Santri sudah mengumpulkan ujian. Gunakan "Buka lagi".', 409);
            }
        } elseif ($action === 'reopen') {
            if ($session['status'] === 'in_progress') {
                fail('Santri masih mengerjakan ujian.', 409);
            }
            $unsuspend = $student['status'] === 'suspended';
            if ($unsuspend && !canManageUser($user, (int) $student['user_id'])) {
                fail('Akun santri ini sedang disuspend. Minta Admin mengaktifkannya terlebih dahulu.', 403);
            }
            db()->prepare('DELETE FROM exam_results WHERE session_id = ?')->execute([$sid]);
            // Jawaban bisa berubah: koreksi manual sebelumnya perlu dinilai ulang
            db()->prepare('UPDATE exam_answers SET graded_by = NULL WHERE session_id = ?')->execute([$sid]);
            db()->prepare("UPDATE exam_sessions SET status = 'in_progress', submitted_at = NULL WHERE id = ?")->execute([$sid]);
            if ($unsuspend) {
                db()->prepare("UPDATE users SET status = 'active', updated_at = NOW() WHERE id = ?")->execute([(int) $student['user_id']]);
            }
        } else {
            fail('Aksi tidak dikenal.');
        }

        // Batas baru = (batas sekarang, atau sekarang bila sudah lewat) + tambahan menit
        $newDeadline = max(sessionDeadline($session, $exam), $now) + $menit * 60;
        $extra = max(0, $newDeadline - sessionBaseDeadline($session, $exam));
        db()->prepare('UPDATE exam_sessions SET extra_seconds = ? WHERE id = ?')->execute([$extra, $sid]);
        db()->commit();
    } catch (Throwable $e) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        throw $e;
    }

    $label = $student['nama_lengkap'] . ' (ujian #' . $examId . ')';
    if ($action === 'add_time') {
        auditLog('session_add_time', 'Menambah waktu ' . $menit . ' menit untuk ' . $label, 'session', $sid);
        ok(['sisa_detik' => $newDeadline - $now], 'Waktu ditambah ' . $menit . ' menit.');
    }
    auditLog('session_reopen', 'Membuka lagi ujian untuk ' . $label . ' (' . $menit . ' menit)', 'session', $sid);
    ok(['sisa_detik' => $newDeadline - $now], 'Ujian dibuka lagi selama ' . $menit . ' menit.');
}

method('GET');

$examId = (int) ($_GET['exam_id'] ?? 0);
if ($examId <= 0) {
    fail('exam_id wajib diisi.');
}
requireExamAccess($user, $examId);

$stmt = db()->prepare('SELECT * FROM exams WHERE id = ? AND deleted_at IS NULL LIMIT 1');
$stmt->execute([$examId]);
$exam = $stmt->fetch();
if (!$exam) {
    fail('Ujian tidak ditemukan.', 404);
}

$totalSoal = (int) db()->query('SELECT COUNT(*) FROM questions WHERE exam_id = ' . $examId)->fetchColumn();

// Santri sasaran: kelas yang dituju ujian; ujian tanpa kelas = semua santri
$classIds = array_map('intval', db()->query('SELECT class_id FROM exam_classes WHERE exam_id = ' . $examId)->fetchAll(PDO::FETCH_COLUMN));
$classFilter = $classIds ? ' AND st.class_id IN (' . implode(',', $classIds) . ')' : '';

$rows = db()->query("SELECT st.id AS student_id, u.id AS user_id, u.nama_lengkap, u.status AS user_status,
        st.nis, c.name AS kelas,
        s.id AS session_id, s.status AS session_status, s.started_at, s.submitted_at, s.extra_seconds,
        (SELECT COUNT(*) FROM exam_answers a WHERE a.session_id = s.id
            AND ((a.selected_option_ids IS NOT NULL AND a.selected_option_ids NOT IN ('', '[]'))
                 OR (a.answer_text IS NOT NULL AND TRIM(a.answer_text) <> ''))) AS terjawab,
        (SELECT COUNT(*) FROM exam_violations v WHERE v.exam_id = $examId AND v.student_id = st.id) AS pelanggaran,
        (SELECT v.description FROM exam_violations v WHERE v.exam_id = $examId AND v.student_id = st.id ORDER BY v.id DESC LIMIT 1) AS pelanggaran_terakhir
    FROM students st
    JOIN users u ON u.id = st.user_id AND u.deleted_at IS NULL
    LEFT JOIN classes c ON c.id = st.class_id
    LEFT JOIN exam_sessions s ON s.id = (SELECT MAX(s2.id) FROM exam_sessions s2 WHERE s2.exam_id = $examId AND s2.student_id = st.id)
    WHERE EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role = 'santri')$classFilter
    ORDER BY c.name, u.nama_lengkap")->fetchAll();

$now = time();
$items = [];
$ringkas = ['belum_mulai' => 0, 'mengerjakan' => 0, 'selesai' => 0, 'tersuspend' => 0];
foreach ($rows as $r) {
    // Status dari sesi ujian INI; "tersuspend" hanya bila suspend terjadi di ujian ini
    // (ada pelanggaran di sesi ini) atau santri belum mulai dan akunnya sedang disuspend
    $suspended = $r['user_status'] === 'suspended';
    if ($suspended && ($r['session_status'] === null || $r['session_status'] === 'in_progress' || (int) $r['pelanggaran'] > 0)) {
        $status = 'tersuspend';
    } elseif ($r['session_status'] === null) {
        $status = 'belum_mulai';
    } elseif ($r['session_status'] === 'in_progress') {
        $status = 'mengerjakan';
    } else {
        $status = 'selesai';
    }
    $ringkas[$status]++;

    $sisa = null;
    if ($status === 'mengerjakan') {
        $sisa = max(0, sessionDeadline(['started_at' => $r['started_at'], 'extra_seconds' => $r['extra_seconds']], $exam) - $now);
    }

    $items[] = [
        'student_id' => (int) $r['student_id'],
        'user_id' => (int) $r['user_id'],
        'nama' => $r['nama_lengkap'],
        'nis' => $r['nis'],
        'kelas' => $r['kelas'],
        'status' => $status,
        'session_status' => $r['session_status'],
        'started_at' => $r['started_at'],
        'submitted_at' => $r['submitted_at'],
        'terjawab' => (int) $r['terjawab'],
        'sisa_detik' => $sisa,
        'tambahan_menit' => (int) round(((int) ($r['extra_seconds'] ?? 0)) / 60),
        'pelanggaran' => (int) $r['pelanggaran'],
        'pelanggaran_terakhir' => $r['pelanggaran_terakhir'],
        'can_manage' => canManageUser($user, (int) $r['user_id']),
    ];
}

ok([
    'exam' => [
        'id' => (int) $exam['id'],
        'judul' => $exam['judul'],
        'status' => $exam['status'],
        'tanggal' => $exam['tanggal'],
        'jam_mulai' => $exam['jam_mulai'],
        'jam_selesai' => $exam['jam_selesai'],
        'durasi' => (int) $exam['durasi'],
        'berakhir' => $exam['status'] === 'selesai' || (($w = examWindow($exam)) !== null && $w[1] < $now),
    ],
    'total_soal' => $totalSoal,
    'ringkasan' => $ringkas,
    'santri' => $items,
]);

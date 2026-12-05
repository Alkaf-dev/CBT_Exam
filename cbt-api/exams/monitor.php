<?php

declare(strict_types=1);

/**
 * Pemantauan ujian berlangsung: semua santri di kelas tujuan beserta status pengerjaannya.
 * Staf dengan akses ke ujian (guru hanya ujian miliknya).
 */

require __DIR__ . '/../_bootstrap.php';

method('GET');
$user = requireAdmin();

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
        s.id AS session_id, s.status AS session_status, s.started_at, s.submitted_at,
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
        $sisa = max(0, sessionDeadline(['started_at' => $r['started_at']], $exam) - $now);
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

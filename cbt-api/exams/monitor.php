<?php

declare(strict_types=1);

/**
 * Pemantauan ujian berlangsung: semua santri di kelas tujuan beserta status pengerjaannya.
 * Staf dengan akses ke ujian (guru hanya ujian miliknya).
 */

require __DIR__ . '/../_bootstrap.php';
require __DIR__ . '/../sessions/_grade.php';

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
        if ($action === 'open_late') {
            // Ujian susulan: santri yang belum pernah mengerjakan diberi sesi baru. Waktunya baru
            // berjalan saat santri masuk (remaining_seconds NULL = belum pernah masuk; lihat
            // activateResumeTime), sehingga bisa dikerjakan walau jadwal ujian sudah lewat.
            if ($session) {
                fail('Santri ini sudah memulai ujian. Gunakan "Buka lagi" atau "Waktu".', 409);
            }
            if (!examIsForStudent($examId, $studentId)) {
                fail('Ujian ini bukan untuk kelas santri tersebut.', 409);
            }
            $unsuspend = $student['status'] === 'suspended';
            if ($unsuspend && !canManageUser($user, (int) $student['user_id'])) {
                fail('Akun santri ini sedang disuspend. Minta Admin mengaktifkannya terlebih dahulu.', 403);
            }
            db()->prepare('SELECT id FROM exams WHERE id = ? FOR UPDATE')->execute([$examId]);
            db()->prepare("INSERT INTO exam_sessions (exam_id, student_id, started_at, remaining_seconds, resume_seconds, status)
                           VALUES (?, ?, NOW(), NULL, ?, 'in_progress')")->execute([$examId, $studentId, $menit * 60]);
            $sid = (int) db()->lastInsertId();
            if ($unsuspend) {
                db()->prepare("UPDATE users SET status = 'active', updated_at = NOW() WHERE id = ?")->execute([(int) $student['user_id']]);
            }
            db()->commit();
            auditLog('session_open_late', 'Membuka ujian susulan untuk ' . $student['nama_lengkap'] . ' (ujian #' . $examId . ', ' . $menit . ' menit)', 'session', $sid);
            ok(['sisa_detik' => $menit * 60], 'Ujian susulan dibuka. Waktu ' . $menit . ' menit mulai berjalan saat santri masuk ke ujian.');
        }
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
            // Nilai praktek (mapel IT) disimpan di baris hasil: baris itu dipertahankan agar tidak
            // hilang, dan dihitung ulang saat santri mengumpulkan lagi
            db()->prepare('DELETE FROM exam_results WHERE session_id = ? AND poin_praktek IS NULL')->execute([$sid]);
            // Jawaban bisa berubah: koreksi manual sebelumnya perlu dinilai ulang
            db()->prepare('UPDATE exam_answers SET graded_by = NULL WHERE session_id = ?')->execute([$sid]);
            db()->prepare("UPDATE exam_sessions SET status = 'in_progress', submitted_at = NULL WHERE id = ?")->execute([$sid]);
            if ($unsuspend) {
                db()->prepare("UPDATE users SET status = 'active', updated_at = NOW() WHERE id = ?")->execute([(int) $student['user_id']]);
            }
        } else {
            fail('Aksi tidak dikenal.');
        }

        if ($action === 'reopen') {
            // Waktu baru mulai berjalan saat santri masuk lagi ke ujian (lihat sessions/start.php),
            // bukan saat tombol ditekan: santri yang perlu login dulu tidak kehilangan waktu.
            db()->prepare('UPDATE exam_sessions SET resume_seconds = ? WHERE id = ?')->execute([$menit * 60, $sid]);
            $newDeadline = $now + $menit * 60;
        } elseif ((int) ($session['resume_seconds'] ?? 0) > 0) {
            // Santri belum masuk lagi sejak dibuka lagi: tambahan masuk ke jatah yang menunggu
            $resume = (int) $session['resume_seconds'] + $menit * 60;
            db()->prepare('UPDATE exam_sessions SET resume_seconds = ? WHERE id = ?')->execute([$resume, $sid]);
            $newDeadline = $now + $resume;
        } else {
            // Tambah waktu: santri sedang mengerjakan, batas langsung diperpanjang
            $newDeadline = max(sessionDeadline($session, $exam), $now) + $menit * 60;
            $extra = max(0, $newDeadline - sessionBaseDeadline($session, $exam));
            db()->prepare('UPDATE exam_sessions SET extra_seconds = ? WHERE id = ?')->execute([$extra, $sid]);
        }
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
    ok(['sisa_detik' => $newDeadline - $now], 'Ujian dibuka lagi. Waktu ' . $menit . ' menit mulai berjalan saat santri masuk ke ujian.');
}

method('GET');

// Sesi yang waktunya habis tetapi belum dikirim santri → kirim & nilai otomatis
finalizeExpiredSessions(db());

/**
 * Baris pemantauan untuk satu ujian (opsional hanya satu kelas).
 * Mengembalikan [items, ringkasan].
 */
function monitorRows(array $user, array $exam, ?int $onlyClassId = null): array
{
    $examId = (int) $exam['id'];
    $now = time();
    $berakhir = $exam['status'] === 'selesai' || (($w = examWindow($exam)) !== null && $w[1] < $now);

    // Santri sasaran: kelas yang dituju ujian; ujian tanpa kelas = semua santri
    $classIds = array_map('intval', db()->query('SELECT class_id FROM exam_classes WHERE exam_id = ' . $examId)->fetchAll(PDO::FETCH_COLUMN));
    if ($onlyClassId !== null) {
        $classIds = [$onlyClassId];
    }
    $classFilter = $classIds ? ' AND st.class_id IN (' . implode(',', $classIds) . ')' : '';

    $rows = db()->query("SELECT st.id AS student_id, u.id AS user_id, u.nama_lengkap, u.status AS user_status,
            st.nis, c.name AS kelas,
            s.id AS session_id, s.status AS session_status, s.started_at, s.submitted_at, s.extra_seconds, s.resume_seconds,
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
        ORDER BY CAST(c.tingkat AS UNSIGNED), c.name, u.nama_lengkap")->fetchAll();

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
        $menungguMasuk = (int) ($r['resume_seconds'] ?? 0) > 0;
        if ($status === 'mengerjakan') {
            $sisa = $menungguMasuk
                ? (int) $r['resume_seconds']
                : max(0, sessionDeadline(['started_at' => $r['started_at'], 'extra_seconds' => $r['extra_seconds']], $exam) - $now);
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
            'menunggu_masuk' => $menungguMasuk && $status === 'mengerjakan',
            'pelanggaran' => (int) $r['pelanggaran'],
            'pelanggaran_terakhir' => $r['pelanggaran_terakhir'],
            'can_manage' => canManageUser($user, (int) $r['user_id']),
            // Info ujian per baris (dipakai mode per kelas)
            'exam_id' => $examId,
            'exam_aktif' => $exam['status'] === 'aktif',
            'berakhir' => $berakhir,
        ];
    }
    return [$items, $ringkas];
}

function examInfo(array $exam, int $totalSoal): array
{
    $now = time();
    $w = examWindow($exam);
    return [
        'id' => (int) $exam['id'],
        'judul' => $exam['judul'],
        'mapel' => $exam['mapel'] ?? null,
        'tipe' => $exam['tipe'] ?? null,
        'status' => $exam['status'],
        'tanggal' => $exam['tanggal'],
        'jam_mulai' => $exam['jam_mulai'],
        'jam_selesai' => $exam['jam_selesai'],
        'durasi' => (int) $exam['durasi'],
        'total_soal' => $totalSoal,
        'belum_mulai' => $w !== null && $w[0] > $now,
        'berakhir' => $exam['status'] === 'selesai' || ($w !== null && $w[1] < $now),
    ];
}

/**
 * Ujian aktif yang belum lewat jam selesai (dan boleh diakses user), beserta kelas tujuannya.
 * Kelas kosong = ujian untuk semua kelas.
 */
const MONITOR_ENDED_DAYS = 7;

function liveExams(array $user): array
{
    $now = time();
    $list = db()->query("SELECT e.*, s.name AS mapel FROM exams e LEFT JOIN subjects s ON s.id = e.subject_id
                         WHERE e.status = 'aktif' AND e.deleted_at IS NULL ORDER BY e.tanggal, e.jam_mulai")->fetchAll();
    $out = [];
    foreach ($list as $e) {
        $w = examWindow($e);
        // Ujian yang sudah berakhir tetap ditampilkan selama 7 hari, agar santri yang belum
        // ikut / belum lengkap masih bisa dibukakan ujian susulan
        if ($w !== null && $w[1] < $now - MONITOR_ENDED_DAYS * 86400) {
            continue;
        }
        if (!canManageExam($user, (int) $e['id'])) {
            continue;
        }
        $e['class_ids'] = array_map('intval', db()->query('SELECT class_id FROM exam_classes WHERE exam_id = ' . (int) $e['id'])->fetchAll(PDO::FETCH_COLUMN));
        $out[] = $e;
    }
    return $out;
}

$examId = (int) ($_GET['exam_id'] ?? 0);
$classId = (int) ($_GET['class_id'] ?? 0);

// Mode daftar kelas: kelas yang sedang punya ujian berlangsung
if ($examId <= 0 && $classId <= 0) {
    $live = liveExams($user);
    $allClasses = db()->query('SELECT id, name FROM classes WHERE deleted_at IS NULL ORDER BY CAST(tingkat AS UNSIGNED), name')->fetchAll();
    $kelas = [];
    foreach ($allClasses as $c) {
        $cid = (int) $c['id'];
        $ujian = array_values(array_filter($live, fn($e) => !$e['class_ids'] || in_array($cid, $e['class_ids'], true)));
        if (!$ujian) {
            continue;
        }
        $kelas[] = [
            'id' => $cid,
            'name' => $c['name'],
            'jumlah_ujian' => count($ujian),
            'sudah_mulai' => count(array_filter($ujian, fn($e) => ($w = examWindow($e)) === null || $w[0] <= time())) > 0,
            'berlangsung' => count(array_filter($ujian, fn($e) => ($w = examWindow($e)) === null || ($w[0] <= time() && $w[1] >= time()))) > 0,
            'semua_berakhir' => count(array_filter($ujian, fn($e) => ($w = examWindow($e)) === null || $w[1] >= time())) === 0,
            'mapel' => array_values(array_unique(array_map(fn($e) => $e['mapel'] ?: $e['judul'], $ujian))),
        ];
    }
    ok(['kelas' => $kelas]);
}

// Mode per kelas: semua santri kelas ini pada ujian-ujian yang sedang berlangsung
if ($classId > 0) {
    $cs = db()->prepare('SELECT id, name FROM classes WHERE id = ? LIMIT 1');
    $cs->execute([$classId]);
    $class = $cs->fetch();
    if (!$class) {
        fail('Kelas tidak ditemukan.', 404);
    }
    $ujian = array_values(array_filter(liveExams($user), fn($e) => !$e['class_ids'] || in_array($classId, $e['class_ids'], true)));

    $exams = [];
    $perStudent = [];
    // Satu baris per santri: ujian yang paling perlu diperhatikan
    $prio = ['tersuspend' => 4, 'mengerjakan' => 3, 'selesai' => 2, 'belum_mulai' => 1];
    $belumUjian = []; // student_id => mapel ujian (yang sudah dimulai) yang belum ia kerjakan
    $semua = []; // semua baris santri × ujian (untuk tampilan per ujian)
    foreach ($ujian as $e) {
        $totalSoal = (int) db()->query('SELECT COUNT(*) FROM questions WHERE exam_id = ' . (int) $e['id'])->fetchColumn();
        $info = examInfo($e, $totalSoal);
        $exams[] = $info;
        [$items] = monitorRows($user, $e, $classId);
        foreach ($items as $it) {
            $it['mapel'] = $e['mapel'] ?: $e['judul'];
            $it['total_soal'] = $totalSoal;
            $sid = $it['student_id'];
            $semua[] = $it;
            $cur = $perStudent[$sid] ?? null;
            if ($it['status'] === 'belum_mulai' && !$info['belum_mulai']) {
                $belumUjian[$sid][] = $it['mapel'];
            }
            // Ujian yang sedang berlangsung didahulukan, lalu yang sudah berakhir; "belum mulai"
            // untuk ujian yang jadwalnya belum tiba tidak menggeser ujian lain.
            $p = $prio[$it['status']] + ($info['berakhir'] ? 10 : 20);
            if ($it['status'] === 'belum_mulai' && $info['belum_mulai']) {
                $p = 0;
            }
            if ($cur === null || $p > $cur['_p']) {
                $it['_p'] = $p;
                $perStudent[$sid] = $it;
            }
        }
    }
    $santri = [];
    $ringkas = ['belum_mulai' => 0, 'mengerjakan' => 0, 'selesai' => 0, 'tersuspend' => 0];
    foreach ($perStudent as $sid => $it) {
        unset($it['_p']);
        // Ujian lain yang sudah dimulai tetapi belum dikerjakan santri ini
        $it['belum_ujian'] = array_values(array_diff($belumUjian[$sid] ?? [], [$it['mapel']]));
        $ringkas[$it['status']]++;
        $santri[] = $it;
    }
    usort($santri, fn($a, $b) => strcmp((string) $a['nama'], (string) $b['nama']));
    ok([
        'kelas' => ['id' => (int) $class['id'], 'name' => $class['name']],
        'ujian' => $exams,
        'ringkasan' => $ringkas,
        'santri' => $santri,
        'semua' => $semua,
    ]);
}

// Mode per ujian (tautan dari Daftar Ujian / Dashboard)
requireExamAccess($user, $examId);

$stmt = db()->prepare('SELECT e.*, s.name AS mapel FROM exams e LEFT JOIN subjects s ON s.id = e.subject_id WHERE e.id = ? AND e.deleted_at IS NULL LIMIT 1');
$stmt->execute([$examId]);
$exam = $stmt->fetch();
if (!$exam) {
    fail('Ujian tidak ditemukan.', 404);
}

$totalSoal = (int) db()->query('SELECT COUNT(*) FROM questions WHERE exam_id = ' . $examId)->fetchColumn();
[$items, $ringkas] = monitorRows($user, $exam);
$info = examInfo($exam, $totalSoal);
foreach ($items as &$it) {
    $it['mapel'] = $exam['mapel'] ?: $exam['judul'];
    $it['total_soal'] = $totalSoal;
}
unset($it);

ok([
    'exam' => $info,
    'ujian' => [$info],
    'total_soal' => $totalSoal,
    'ringkasan' => $ringkas,
    'santri' => $items,
]);

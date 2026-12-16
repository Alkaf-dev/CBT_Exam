<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';
require __DIR__ . '/../sessions/_grade.php';

$user = requireAuth();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET' && isset($_GET['deleted'])) {
    // Ujian terhapus (dapat dipulihkan) — khusus pengelola
    requireAdmin();
    if (!isManager($user)) {
        fail('Forbidden', 403);
    }
    $rows = db()->query("SELECT e.id, e.judul, e.tipe, e.tanggal, e.status, e.deleted_at, s.name AS mapel,
               (SELECT GROUP_CONCAT(c.name ORDER BY CAST(c.tingkat AS UNSIGNED), c.name SEPARATOR ', ')
                  FROM classes c WHERE c.id IN (SELECT ec.class_id FROM exam_classes ec WHERE ec.exam_id = e.id)) AS kelas,
               (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) AS jumlah_soal,
               (SELECT COUNT(*) FROM exam_sessions es WHERE es.exam_id = e.id) AS jumlah_peserta
        FROM exams e LEFT JOIN subjects s ON s.id = e.subject_id
        WHERE e.deleted_at IS NOT NULL
        ORDER BY e.deleted_at DESC, e.id DESC LIMIT 100")->fetchAll();
    ok(array_map(fn ($r) => [
        'id' => (int) $r['id'],
        'judul' => $r['judul'],
        'mapel' => $r['mapel'],
        'tipe' => $r['tipe'],
        'kelas' => $r['kelas'] ?? '',
        'tanggal' => $r['tanggal'],
        'status' => $r['status'],
        'deleted_at' => $r['deleted_at'],
        'jumlah_soal' => (int) $r['jumlah_soal'],
        'jumlah_peserta' => (int) $r['jumlah_peserta'],
    ], $rows), 'OK');
}

if ($method === 'GET') {
    $uid = (int) $user['id'];
    $studentId = $user['role'] === 'santri' ? (string) (studentIdForUser($uid) ?? 0) : '0';

    // Hitungan alur ujian hanya untuk staf (tidak dihitung untuk daftar ujian santri)
    $staffCols = $user['role'] === 'santri' ? '' : ",
                   (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) AS jumlah_soal,
                   (SELECT COUNT(*) FROM exam_sessions es2 WHERE es2.exam_id = e.id AND es2.status = 'submitted'
                      AND EXISTS (SELECT 1 FROM questions q2 WHERE q2.exam_id = e.id
                        AND (q2.tipe = 'esai' OR (q2.tipe = 'isian' AND (q2.kunci_text IS NULL OR TRIM(q2.kunci_text) = ''))))) AS perlu_koreksi,
                   (SELECT COUNT(*) FROM exam_sessions es3 WHERE es3.exam_id = e.id) AS jumlah_peserta,
                   (SELECT u.nama_lengkap FROM users u WHERE u.id = e.created_by) AS nama_pengampu,
                   (SELECT t.id FROM teachers t WHERE t.user_id = e.created_by LIMIT 1) AS pengampu_teacher_id";
    $sql = "SELECT e.*, s.name AS mapel, s.kode AS kode,
                   (SELECT GROUP_CONCAT(c.name ORDER BY CAST(c.tingkat AS UNSIGNED), c.name SEPARATOR ', ')
                      FROM classes c
                     WHERE c.id IN (SELECT ec.class_id FROM exam_classes ec WHERE ec.exam_id = e.id)) AS kelas,
                   (SELECT sem.name FROM semesters sem WHERE sem.id = e.semester_id) AS semester,
                   (SELECT sem.semester_ke FROM semesters sem WHERE sem.id = e.semester_id) AS semester_ke,
                   (SELECT t.name FROM academic_years t WHERE t.id = (SELECT sem.academic_year_id FROM semesters sem WHERE sem.id = e.semester_id)) AS tahun_ajaran,
                   (SELECT es.status FROM exam_sessions es
                     WHERE es.exam_id = e.id AND es.student_id = ?
                     ORDER BY es.id DESC LIMIT 1) AS session_status,
                   (SELECT er.nilai FROM exam_results er
                     WHERE er.exam_id = e.id AND er.student_id = ?
                     ORDER BY er.id DESC LIMIT 1) AS nilai" . $staffCols . "
            FROM exams e
            LEFT JOIN subjects s ON s.id = e.subject_id
            WHERE e.deleted_at IS NULL" . ($user['role'] === 'guru' ? ' AND ' . guruExamScopeSql((int) $uid) : '') . "
            ORDER BY e.tanggal DESC, e.id DESC";

    $stmt = db()->prepare($sql);
    // Guru melihat ujian miliknya + ujian mapel yang ia ampu; Super Admin & Admin melihat semua
    $stmt->execute([$studentId, $studentId]);
    $rows = $stmt->fetchAll();

    $isStudent = $user['role'] === 'santri';
    $now = time();
    $out = [];
    foreach ($rows as $e) {
        // Santri hanya melihat ujian yang sudah dibuka/selesai dan ditujukan untuk kelasnya
        if ($isStudent && ($e['status'] === 'draft' || !examIsForStudent((int) $e['id'], (int) $studentId))) {
            continue;
        }
        $out[] = [
            'id' => (int) $e['id'],
            'subject_id' => (int) $e['subject_id'],
            'semester_id' => (int) $e['semester_id'],
            'created_by' => (int) $e['created_by'],
            'judul' => $e['judul'],
            'tipe' => $e['tipe'],
            'mapel' => $e['mapel'],
            'kode' => $e['kode'],
            'kelas' => $e['kelas'] ?? '',
            'deskripsi' => $e['deskripsi'],
            'durasi' => (int) $e['durasi'],
            'tanggal' => $e['tanggal'],
            'jam_mulai' => $e['jam_mulai'],
            'jam_selesai' => $e['jam_selesai'],
            'kkm' => (float) $e['kkm'],
            'poin_praktek_maks' => (float) ($e['poin_praktek_maks'] ?? 0),
            'acak_soal' => (int) $e['acak_soal'],
            'acak_opsi' => (int) $e['acak_opsi'],
            'status' => $e['status'],
            'semester' => $e['semester'],
            'semester_ke' => $e['semester_ke'] !== null ? (int) $e['semester_ke'] : null,
            'tahun_ajaran' => $e['tahun_ajaran'],
            'session_status' => $e['session_status'],
            // Nilai tidak dikirim ke santri (hasil ujian hanya untuk guru & admin)
            'nilai' => !$isStudent && $e['nilai'] !== null ? (float) $e['nilai'] : null,
            'created_at' => $e['created_at'],
            // Dihitung dengan jam server, agar tampilan tidak bergantung pada jam perangkat santri
            'detik_menuju_mulai' => ($w = examWindow($e)) !== null ? $w[0] - $now : null,
            'detik_menuju_selesai' => $w !== null ? $w[1] - $now : null,
        ];
        // Informasi pengelolaan (alur ujian) hanya untuk staf
        if (!$isStudent) {
            $out[count($out) - 1] += [
                'jumlah_soal' => (int) $e['jumlah_soal'],
                'perlu_koreksi' => (int) $e['perlu_koreksi'],
                'jumlah_peserta' => (int) $e['jumlah_peserta'],
                'nama_pengampu' => $e['nama_pengampu'],
                'pengampu_teacher_id' => $e['pengampu_teacher_id'] !== null ? (int) $e['pengampu_teacher_id'] : null,
            ];
        }
    }

    ok($out, 'OK');
}

if ($method === 'POST' && input('action') === 'restore') {
    // Pulihkan ujian yang terhapus — khusus pengelola
    requireAdmin();
    if (!isManager($user)) {
        fail('Hanya Super Admin/Admin yang dapat memulihkan ujian.', 403);
    }
    $id = (int) input('id', 0);
    $upd = db()->prepare('UPDATE exams SET deleted_at = NULL, updated_at = NOW() WHERE id = ? AND deleted_at IS NOT NULL');
    $upd->execute([$id]);
    if ($upd->rowCount() === 0) {
        fail('Ujian terhapus tidak ditemukan.', 404);
    }
    auditLog('exam_restore', 'Memulihkan ujian #' . $id, 'exam', $id);
    ok(['id' => $id], 'Ujian dipulihkan.');
}

if ($method === 'POST' && input('action') === 'reset') {
    // Reset ujian: hapus sesi, jawaban, nilai & pelanggaran (semua santri atau santri tertentu)
    // sehingga ujian bisa dikerjakan ulang dari awal. Khusus pengelola.
    requireAdmin();
    if (!isManager($user)) {
        fail('Hanya Super Admin/Admin yang dapat mereset ujian.', 403);
    }
    $id = (int) input('id', 0);
    $ex = db()->prepare('SELECT id, judul FROM exams WHERE id = ? AND deleted_at IS NULL LIMIT 1');
    $ex->execute([$id]);
    $exam = $ex->fetch();
    if (!$exam) {
        fail('Ujian tidak ditemukan.', 404);
    }
    $studentIds = input('student_ids');
    $partial = is_array($studentIds);
    $studentIds = $partial ? array_values(array_unique(array_filter(array_map('intval', $studentIds)))) : [];
    if ($partial && !$studentIds) {
        fail('Pilih minimal satu santri.');
    }
    $stFilter = $partial ? ' AND student_id IN (' . implode(',', $studentIds) . ')' : '';

    $aktifkan = 0;
    try {
        $dihapus = inTransactionWithRetry(db(), function (PDO $pdo) use ($id, $stFilter, $user, &$aktifkan) {
            // Akun yang tersuspend karena pelanggaran di ujian ini diaktifkan kembali
            $sus = $pdo->query("SELECT DISTINCT u.id FROM exam_violations v JOIN students st ON st.id = v.student_id
                                JOIN users u ON u.id = st.user_id
                                WHERE v.exam_id = $id AND v.is_resolved = 0 AND u.status = 'suspended'" . str_replace('student_id', 'v.student_id', $stFilter))
                ->fetchAll(PDO::FETCH_COLUMN);
            $act = $pdo->prepare("UPDATE users SET status = 'active', updated_at = NOW() WHERE id = ?");
            foreach ($sus as $uid) {
                if (canManageUser($user, (int) $uid)) {
                    $act->execute([(int) $uid]);
                    $aktifkan++;
                }
            }
            $sids = array_map('intval', $pdo->query("SELECT id FROM exam_sessions WHERE exam_id = $id$stFilter")->fetchAll(PDO::FETCH_COLUMN));
            if ($sids) {
                $in = implode(',', $sids);
                $pdo->exec("DELETE FROM exam_results WHERE session_id IN ($in)");
                $pdo->exec("DELETE FROM exam_answers WHERE session_id IN ($in)");
                $pdo->exec("DELETE FROM exam_sessions WHERE id IN ($in)");
            }
            $pdo->exec("DELETE FROM exam_results WHERE exam_id = $id$stFilter");
            // Riwayat pelanggaran tidak dihapus: hanya ditandai sudah direset, agar tetap bisa dilihat
            // di menu Riwayat Pelanggaran dan tidak dihitung lagi di Pantau Ujian.
            $pdo->exec("UPDATE exam_violations SET is_resolved = 1 WHERE exam_id = $id AND is_resolved = 0$stFilter");
            return count($sids);
        });
    } catch (Throwable $e) {
        error_log('CBT reset error (exam ' . $id . '): ' . $e->getMessage());
        fail('Gagal mereset ujian.', 500);
    }

    auditLog('exam_reset', 'Mereset ujian #' . $id . ' (' . ($partial ? count($studentIds) . ' santri' : 'semua santri') . ', ' . $dihapus . ' sesi dihapus)', 'exam', $id);
    ok(['sesi_dihapus' => $dihapus, 'santri_diaktifkan' => $aktifkan], 'Ujian direset.');
}

if ($method === 'POST' && input('action') === 'duplicate') {
    // Salin ujian beserta soal & opsinya sebagai draft baru (tanpa sesi/nilai)
    requireAdmin();
    $srcId = (int) input('id', 0);
    if ($srcId <= 0) {
        fail('id wajib diisi.');
    }
    requireExamAccess($user, $srcId);
    $src = db()->prepare('SELECT * FROM exams WHERE id = ? AND deleted_at IS NULL LIMIT 1');
    $src->execute([$srcId]);
    $e = $src->fetch();
    if (!$e) {
        fail('Ujian tidak ditemukan.', 404);
    }

    $classIds = input('class_ids');
    if (is_array($classIds)) {
        $classIds = array_values(array_unique(array_filter(array_map('intval', $classIds))));
    } else {
        $classIds = array_map('intval', db()->query('SELECT class_id FROM exam_classes WHERE exam_id = ' . $srcId)->fetchAll(PDO::FETCH_COLUMN));
    }
    $tipe = trim((string) input('tipe', $e['tipe'])) ?: $e['tipe'];
    $judul = trim((string) input('judul', '')) ?: $e['judul'];

    db()->beginTransaction();
    try {
        db()->prepare('INSERT INTO exams (subject_id, semester_id, created_by, judul, tipe, deskripsi, durasi, tanggal, jam_mulai, jam_selesai, kkm, acak_soal, acak_opsi, status)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([
                $e['subject_id'], activeSemesterId() ?: $e['semester_id'], $e['created_by'], $judul, $tipe, $e['deskripsi'],
                $e['durasi'], $e['tanggal'], $e['jam_mulai'], $e['jam_selesai'], $e['kkm'], $e['acak_soal'], $e['acak_opsi'], 'draft',
            ]);
        $newId = (int) db()->lastInsertId();

        $ec = db()->prepare('INSERT INTO exam_classes (exam_id, class_id) VALUES (?, ?)');
        foreach ($classIds as $cid) {
            $ec->execute([$newId, $cid]);
        }

        $qIns = db()->prepare('INSERT INTO questions (exam_id, tipe, pertanyaan, gambar, kunci_text, poin, urutan) VALUES (?, ?, ?, ?, ?, ?, ?)');
        $oSel = db()->prepare('SELECT teks_opsi, gambar, is_correct, urutan FROM question_options WHERE question_id = ? ORDER BY urutan, id');
        $oIns = db()->prepare('INSERT INTO question_options (question_id, teks_opsi, gambar, is_correct, urutan) VALUES (?, ?, ?, ?, ?)');
        $qs = db()->prepare('SELECT * FROM questions WHERE exam_id = ? ORDER BY urutan, id');
        $qs->execute([$srcId]);
        $jumlah = 0;
        foreach ($qs->fetchAll() as $q) {
            $qIns->execute([$newId, $q['tipe'], $q['pertanyaan'], $q['gambar'], $q['kunci_text'], $q['poin'], $q['urutan']]);
            $newQ = (int) db()->lastInsertId();
            $oSel->execute([(int) $q['id']]);
            foreach ($oSel->fetchAll() as $o) {
                $oIns->execute([$newQ, $o['teks_opsi'], $o['gambar'], $o['is_correct'], $o['urutan']]);
            }
            $jumlah++;
        }
        db()->commit();
    } catch (Throwable $ex) {
        db()->rollBack();
        fail('Gagal menduplikat ujian: ' . $ex->getMessage(), 500);
    }
    auditLog('exam_duplicate', 'Menduplikat ujian #' . $srcId . ' menjadi #' . $newId . ' (' . $jumlah . ' soal)', 'exam', $newId);
    ok(['id' => $newId, 'jumlah_soal' => $jumlah], 'Ujian berhasil diduplikat.');
}

if ($method === 'POST' || $method === 'PUT' || $method === 'PATCH') {
    requireAdmin();

    // Saat mengubah (PUT), mapel & kelas opsional: tidak dikirim = tidak diubah
    // (dipakai dialog aktivasi yang hanya mengubah jadwal & status)
    $subjectId = (int) input('subject_id', 0);
    if ($subjectId <= 0 && ($method === 'POST' || input('subject_id') !== null)) {
        fail('subject_id wajib diisi.');
    }
    $classIdsGiven = input('class_ids') !== null;

    $classIds = input('class_ids', []);
    if (!is_array($classIds)) {
        $classIds = [];
    }
    $classIds = array_values(array_filter(array_map('intval', $classIds)));

    // Jadwal (tanggal & sesi jam) dan aktivasi/status ujian khusus Super Admin
    $canActivate = $user['role'] === 'super_admin';
    if (!$canActivate && $method !== 'POST') {
        foreach (['tanggal', 'jam_mulai', 'jam_selesai', 'status'] as $f) {
            if (input($f) !== null) {
                fail('Jadwal dan aktivasi ujian hanya dapat diatur oleh Super Admin.', 403);
            }
        }
    }

    if ($method === 'POST') {
        $judul = trim((string) input('judul', ''));
        if ($judul === '') {
            fail('judul wajib diisi.');
        }

        $semesterId = (int) input('semester_id', activeSemesterId());
        // Guru selalu menjadi pemilik ujian yang dibuatnya; pengelola boleh menunjuk guru lain
        $createdBy = isManager($user) ? (int) input('created_by', $user['id']) : (int) $user['id'];
        // Pengelola bisa langsung menugaskan ujian ke seorang guru (teacher_id = teachers.id)
        $teacherId = (int) input('teacher_id', 0);
        if (isManager($user) && $teacherId > 0) {
            $tu = db()->prepare('SELECT user_id FROM teachers WHERE id = ? LIMIT 1');
            $tu->execute([$teacherId]);
            $createdBy = (int) ($tu->fetchColumn() ?: $createdBy);
        }

        db()->beginTransaction();
        try {
            $ins = db()->prepare('INSERT INTO exams (subject_id, semester_id, created_by, judul, tipe, deskripsi, durasi, tanggal, jam_mulai, jam_selesai, kkm, acak_soal, acak_opsi, status)
                                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
            $ins->execute([
                $subjectId,
                $semesterId,
                $createdBy,
                $judul,
                trim((string) input('tipe', 'STS')) ?: 'STS',
                input('deskripsi'),
                (int) input('durasi', 90),
                $canActivate ? (string) input('tanggal', date('Y-m-d')) : date('Y-m-d'),
                $canActivate ? (string) input('jam_mulai', '07:30') : '07:30',
                $canActivate ? (string) input('jam_selesai', '09:30') : '09:30',
                (float) input('kkm', 75),
                (int) (bool) input('acak_soal', 0),
                (int) (bool) input('acak_opsi', 0),
                $canActivate && in_array((string) input('status', 'draft'), ['draft', 'aktif', 'selesai'], true) ? (string) input('status', 'draft') : 'draft',
            ]);
            $examId = (int) db()->lastInsertId();

            $ec = db()->prepare('INSERT INTO exam_classes (exam_id, class_id) VALUES (?, ?)');
            foreach ($classIds as $cid) {
                $ec->execute([$examId, $cid]);
            }

            db()->commit();
            auditLog('exam_create', 'Membuat ujian "' . (string) input('judul', '') . '"', 'exam', $examId);
            ok(['id' => $examId], 'Ujian berhasil dibuat.');
        } catch (Throwable $e) {
            db()->rollBack();
            fail('Gagal membuat ujian: ' . $e->getMessage(), 500);
        }
    }

    $id = (int) input('id', $_GET['id'] ?? 0);
    if ($id <= 0) {
        fail('id wajib diisi.');
    }
    requireExamAccess($user, $id);

    db()->beginTransaction();
    try {
        $fields = [];
        $values = [];
        if ($subjectId > 0) {
            $fields[] = 'subject_id = ?';
            $values[] = $subjectId;
        }
        $optional = [
            'judul' => fn($v) => trim((string) $v),
            'tipe' => fn($v) => trim((string) $v),
            'deskripsi' => fn($v) => $v,
            'tanggal' => fn($v) => (string) $v,
            'jam_mulai' => fn($v) => (string) $v,
            'jam_selesai' => fn($v) => (string) $v,
            'status' => fn($v) => in_array((string) $v, ['draft', 'aktif', 'selesai'], true) ? (string) $v : 'draft',
        ];
        foreach ($optional as $f => $cast) {
            $v = input($f);
            if ($v !== null) {
                $fields[] = "$f = ?";
                $values[] = $cast($v);
            }
        }
        if (input('durasi') !== null) {
            $fields[] = 'durasi = ?';
            $values[] = (int) input('durasi');
        }
        if (input('kkm') !== null) {
            $fields[] = 'kkm = ?';
            $values[] = (float) input('kkm');
        }
        if (input('semester_id') !== null) {
            $fields[] = 'semester_id = ?';
            $values[] = (int) input('semester_id');
        }
        if (input('acak_soal') !== null) {
            $fields[] = 'acak_soal = ?';
            $values[] = (int) (bool) input('acak_soal');
        }
        if (input('acak_opsi') !== null) {
            $fields[] = 'acak_opsi = ?';
            $values[] = (int) (bool) input('acak_opsi');
        }
        // Ganti guru pengampu (pemilik ujian): hanya Super Admin & Admin
        $newTeacherId = (int) input('teacher_id', 0);
        if ($newTeacherId > 0 && isManager($user)) {
            $tu = db()->prepare("SELECT t.user_id FROM teachers t JOIN users u ON u.id = t.user_id WHERE t.id = ? AND u.deleted_at IS NULL LIMIT 1");
            $tu->execute([$newTeacherId]);
            $teacherUserId = $tu->fetchColumn();
            if ($teacherUserId === false) {
                throw new RuntimeException('Guru pengampu tidak ditemukan.');
            }
            $fields[] = 'created_by = ?';
            $values[] = (int) $teacherUserId;
        }

        $values[] = $id;
        $fields[] = 'updated_at = NOW()';
        db()->prepare('UPDATE exams SET ' . implode(', ', $fields) . ' WHERE id = ? AND deleted_at IS NULL')->execute($values);

        if ($classIdsGiven) {
            db()->prepare('DELETE FROM exam_classes WHERE exam_id = ?')->execute([$id]);
            $ec = db()->prepare('INSERT INTO exam_classes (exam_id, class_id) VALUES (?, ?)');
            foreach ($classIds as $cid) {
                $ec->execute([$id, $cid]);
            }
        }

        db()->commit();
        auditLog('exam_update', 'Mengubah ujian #' . $id . (input('status') !== null ? ' (status: ' . (string) input('status') . ')' : ''), 'exam', $id);
        ok(['id' => $id], 'Ujian diperbarui.');
    } catch (Throwable $e) {
        db()->rollBack();
        fail('Gagal memperbarui ujian: ' . $e->getMessage(), 500);
    }
}

if ($method === 'DELETE') {
    requireAdmin();
    $id = (int) ($_GET['id'] ?? input('id', 0));
    if ($id <= 0) {
        fail('id wajib diisi.');
    }
    requireExamAccess($user, $id);
    db()->prepare('UPDATE exams SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?')->execute([$id]);
    auditLog('exam_delete', 'Menghapus ujian #' . $id, 'exam', (int) $id);
    ok(null, 'Ujian dihapus.');
}

fail('Method not allowed', 405);

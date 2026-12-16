<?php

declare(strict_types=1);

/**
 * Tes otomatis aturan keamanan API CBT.
 *
 * Menjalankan server PHP sementara, membuat data uji (santri, guru, ujian) di database,
 * menguji aksesnya, lalu menghapus semua data uji tersebut.
 *
 * Jalankan dari folder proyek:  php tests/api-security-test.php
 * Database memakai DB_* environment variable / cbt-api/config.php (default: cbt, root, tanpa password).
 * JANGAN jalankan terhadap database produksi.
 */

$root = dirname(__DIR__);
$config = is_file("$root/cbt-api/config.php") ? require "$root/cbt-api/config.php" : [];
$cfg = fn(string $k, string $d) => getenv($k) !== false ? (string) getenv($k) : (string) ($config[$k] ?? $d);

date_default_timezone_set($cfg('APP_TIMEZONE', 'Asia/Jakarta'));
$pdo = new PDO(
    sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $cfg('DB_HOST', '127.0.0.1'), $cfg('DB_PORT', '3306'), $cfg('DB_NAME', 'cbt')),
    $cfg('DB_USER', 'root'),
    $cfg('DB_PASS', ''),
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]
);
$pdo->exec("SET time_zone = '" . date('P') . "'");

// ---------- Server sementara ----------
$port = 18000 + random_int(0, 999);
$base = "http://127.0.0.1:$port/cbt-api";
$server = proc_open(
    [PHP_BINARY, '-S', "127.0.0.1:$port", '-t', "$root/cbt-api", "$root/cbt-api/router.php"],
    [0 => ['pipe', 'r'], 1 => ['file', PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null', 'w'], 2 => ['file', PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null', 'w']],
    $pipes
);
for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $port); $i++) {
    usleep(100000);
}

// ---------- HTTP helper (cookie per "browser") ----------
function http(string $method, string $url, ?array $body, array &$cookies): array
{
    $headers = ['Content-Type: application/json'];
    if ($cookies) {
        $headers[] = 'Cookie: ' . implode('; ', array_map(fn($k, $v) => "$k=$v", array_keys($cookies), $cookies));
    }
    $ctx = stream_context_create(['http' => [
        'method' => $method,
        'header' => implode("\r\n", $headers),
        'content' => $body !== null ? json_encode($body) : '',
        'ignore_errors' => true,
    ]]);
    $raw = @file_get_contents($url, false, $ctx);
    $status = 0;
    foreach ($http_response_header ?? [] as $h) {
        if (preg_match('#^HTTP/\S+ (\d+)#', $h, $m)) {
            $status = (int) $m[1];
        }
        if (preg_match('/^Set-Cookie:\s*([^=]+)=([^;]*)/i', $h, $m)) {
            $cookies[$m[1]] = $m[2];
        }
    }
    return [$status, json_decode((string) $raw, true)];
}

$passed = 0;
$failed = 0;
function check(string $name, bool $ok, string $detail = ''): void
{
    global $passed, $failed;
    $ok ? $passed++ : $failed++;
    echo ($ok ? "  [OK]   " : "  [GAGAL] ") . $name . ($ok || $detail === '' ? '' : "  ($detail)") . PHP_EOL;
}

// ---------- Data uji ----------
$tag = 'zztest_' . bin2hex(random_bytes(3));
$pw = 'Rahasia#' . bin2hex(random_bytes(3));
$hash = password_hash($pw, PASSWORD_BCRYPT);
$created = ['users' => [], 'exams' => [], 'classes' => [], 'subjects' => []];

try {
    $pdo->prepare('INSERT INTO classes (tingkat, name) VALUES (?, ?)')->execute(['99', "$tag-A"]);
    $classA = (int) $pdo->lastInsertId();
    $pdo->prepare('INSERT INTO classes (tingkat, name) VALUES (?, ?)')->execute(['99', "$tag-B"]);
    $classB = (int) $pdo->lastInsertId();
    $created['classes'] = [$classA, $classB];
    $pdo->prepare('INSERT INTO subjects (kode, name) VALUES (?, ?)')->execute([substr($tag, 0, 20), "Mapel $tag"]);
    $subjectId = (int) $pdo->lastInsertId();
    $created['subjects'][] = $subjectId;
    $semesterId = (int) ($pdo->query('SELECT id FROM semesters ORDER BY is_active DESC, id LIMIT 1')->fetchColumn() ?: 0);
    if ($semesterId === 0) {
        throw new RuntimeException('Butuh minimal satu semester di database.');
    }

    $mkUser = function (string $suffix, string $role) use ($pdo, $tag, $hash, &$created): int {
        $pdo->prepare("INSERT INTO users (username, email, password_hash, role, nama_lengkap, status) VALUES (?, ?, ?, ?, ?, 'active')")
            ->execute(["{$tag}_$suffix", "{$tag}_$suffix@test.local", $hash, $role, "Uji $suffix"]);
        $id = (int) $pdo->lastInsertId();
        $pdo->prepare('INSERT INTO user_roles (user_id, role) VALUES (?, ?)')->execute([$id, $role]);
        $created['users'][] = $id;
        return $id;
    };
    $santriUser = $mkUser('santri', 'santri');
    $pdo->prepare('INSERT INTO students (user_id, class_id, nis) VALUES (?, ?, ?)')->execute([$santriUser, $classA, "{$tag}_nis"]);
    $studentId = (int) $pdo->lastInsertId();
    $guruUser = $mkUser('guru', 'guru');
    $pdo->prepare('INSERT INTO teachers (user_id) VALUES (?)')->execute([$guruUser]);
    $adminUser = $mkUser('admin', 'super_admin');
    $staffAdmin = $mkUser('adm', 'admin');

    $mkExam = function (string $judul, string $status, ?int $classId, string $mulai, string $selesai) use ($pdo, $subjectId, $semesterId, $adminUser, &$created): int {
        $pdo->prepare('INSERT INTO exams (subject_id, semester_id, created_by, judul, durasi, tanggal, jam_mulai, jam_selesai, status) VALUES (?, ?, ?, ?, 60, ?, ?, ?, ?)')
            ->execute([$subjectId, $semesterId, $adminUser, $judul, date('Y-m-d', strtotime($mulai)), date('H:i:s', strtotime($mulai)), date('H:i:s', strtotime($selesai)), $status]);
        $id = (int) $pdo->lastInsertId();
        if ($classId !== null) {
            $pdo->prepare('INSERT INTO exam_classes (exam_id, class_id) VALUES (?, ?)')->execute([$id, $classId]);
        }
        $created['exams'][] = $id;
        return $id;
    };
    $examOpen = $mkExam('Ujian terbuka', 'aktif', $classA, '-30 minutes', '+90 minutes');
    $examDraft = $mkExam('Ujian draft', 'draft', $classA, '-30 minutes', '+90 minutes');
    $examOther = $mkExam('Ujian kelas lain', 'aktif', $classB, '-30 minutes', '+90 minutes');
    $examLater = $mkExam('Ujian belum mulai', 'aktif', $classA, '+3 hours', '+5 hours');

    $pdo->prepare("INSERT INTO questions (exam_id, tipe, pertanyaan, poin, urutan) VALUES (?, 'pg', 'Berapa 1+1?', 10, 1)")->execute([$examOpen]);
    $qid = (int) $pdo->lastInsertId();
    $pdo->prepare('INSERT INTO question_options (question_id, teks_opsi, is_correct, urutan) VALUES (?, ?, ?, ?)')->execute([$qid, '2', 1, 1]);
    $correctOpt = (int) $pdo->lastInsertId();
    $pdo->prepare('INSERT INTO question_options (question_id, teks_opsi, is_correct, urutan) VALUES (?, ?, ?, ?)')->execute([$qid, '3', 0, 2]);

    // ---------- Tes ----------
    $s = [];
    $g = [];
    [$st] = http('POST', "$base/auth/login.php", ['identifier' => "{$tag}_santri", 'password' => $pw], $s);
    check('Santri bisa login', $st === 200, "status $st");
    [$st] = http('POST', "$base/auth/login.php", ['identifier' => "{$tag}_guru", 'password' => $pw], $g);
    check('Guru bisa login', $st === 200, "status $st");

    echo PHP_EOL . "Daftar ujian & soal (santri)" . PHP_EOL;
    [, $res] = http('GET', "$base/exams/manage.php", null, $s);
    $ids = array_map(fn($e) => (int) $e['id'], $res['data'] ?? []);
    check('Ujian draft tidak terlihat', !in_array($examDraft, $ids, true));
    check('Ujian kelas lain tidak terlihat', !in_array($examOther, $ids, true));
    check('Ujian kelasnya terlihat', in_array($examOpen, $ids, true));

    [$st, $res] = http('GET', "$base/exams/questions.php?exam_id=$examOpen", null, $s);
    $json = json_encode($res);
    check('Soal ujian terbuka bisa dimuat', $st === 200, "status $st");
    check('Soal TIDAK berisi kunci jawaban', !str_contains($json, '"kunci"') && !str_contains($json, '"is_correct"'));
    [$st] = http('GET', "$base/exams/questions.php?exam_id=$examDraft", null, $s);
    check('Soal ujian draft ditolak', $st === 403, "status $st");

    echo PHP_EOL . "Memulai ujian" . PHP_EOL;
    [$st] = http('POST', "$base/sessions/start.php", ['exam_id' => $examDraft], $s);
    check('Mulai ujian draft ditolak', $st === 403, "status $st");
    [$st] = http('POST', "$base/sessions/start.php", ['exam_id' => $examOther], $s);
    check('Mulai ujian kelas lain ditolak', $st === 403, "status $st");
    [$st] = http('POST', "$base/sessions/start.php", ['exam_id' => $examLater], $s);
    check('Mulai ujian sebelum jadwal ditolak', $st === 403, "status $st");
    [$st, $res] = http('GET', "$base/exams/manage.php", null, $s);
    $later = array_values(array_filter($res['data'] ?? [], fn ($e) => (int) $e['id'] === $examLater))[0] ?? [];
    check('Daftar ujian santri memberi hitung mundur dari jam server', $st === 200 && ($later['detik_menuju_mulai'] ?? 0) > 0 && ($later['detik_menuju_selesai'] ?? 0) > $later['detik_menuju_mulai'], "status $st");
    [$st, $res] = http('POST', "$base/sessions/start.php", ['exam_id' => $examOpen], $s);
    $sessionId = (int) ($res['data']['session_id'] ?? 0);
    check('Mulai ujian terbuka berhasil', $st === 200 && $sessionId > 0, "status $st");

    echo PHP_EOL . "Selama ujian" . PHP_EOL;
    [$st] = http('GET', "$base/sessions/results.php?session_id=$sessionId", null, $s);
    check('Hasil/kunci sesi berjalan ditolak', $st === 403, "status $st");
    [$st] = http('GET', "$base/sessions/submission_reference.php?exam_id=$examOpen", null, $s);
    check('Jawaban santri lain ditolak', $st === 403, "status $st");
    [$st] = http('POST', "$base/sessions/save_answer.php", ['session_id' => $sessionId, 'question_id' => $qid, 'selected_option_ids' => $correctOpt], $s);
    $isCorrect = $pdo->query("SELECT is_correct FROM exam_answers WHERE session_id = $sessionId AND question_id = $qid")->fetchColumn();
    check('Jawaban PG (angka tunggal) dinilai benar', $st === 200 && (int) $isCorrect === 1, "status $st, is_correct=" . var_export($isCorrect, true));


    $pdo->prepare('UPDATE exam_sessions SET started_at = NOW() - INTERVAL 3 HOUR WHERE id = ?')->execute([$sessionId]);
    [$st] = http('POST', "$base/sessions/save_answer.php", ['session_id' => $sessionId, 'question_id' => $qid, 'selected_option_ids' => [$correctOpt]], $s);
    check('Simpan jawaban setelah waktu habis ditolak', $st === 403, "status $st");

    // Nilai = jumlah poin yang diperoleh (bukan persentase): soal benar 10 poin + soal kosong 30 poin
    $pdo->prepare("INSERT INTO questions (exam_id, tipe, pertanyaan, poin, urutan) VALUES (?, 'esai', 'Jelaskan.', 30, 2)")->execute([$examOpen]);
    require_once __DIR__ . '/../cbt-api/sessions/_grade.php';
    if (!function_exists('nilaiStatus')) {
        function nilaiStatus(float $t, float $m, float $k): string { return ($m > 0 ? round($t / $m * 100, 2) : 0) >= $k ? 'lulus' : 'remedial'; }
    }
    $g1 = gradeSession($pdo, $sessionId);
    check('Nilai = jumlah poin yang diperoleh (10 dari 40 poin)', (float) ($g1['nilai'] ?? -1) === 10.0 && (float) $g1['max_poin'] === 40.0, 'nilai ' . var_export($g1['nilai'] ?? null, true));
    check('Ketuntasan memakai persentase poin terhadap KKM', ($g1['status'] ?? '') === 'remedial', 'status ' . var_export($g1['status'] ?? null, true));

    // Santri tidak boleh melihat hasil ujiannya sendiri (nilai/detail jawaban hanya untuk staf)
    [$st] = http('GET', "$base/sessions/results.php?session_id=$sessionId", null, $s);
    check('Santri tidak bisa melihat detail hasil ujian yang sudah selesai', $st === 403, "status $st");
    [$st, $res] = http('GET', "$base/sessions/results.php", null, $s);
    $mine = array_values(array_filter($res['data'] ?? [], fn ($r) => (int) ($r['session_id'] ?? 0) === $sessionId))[0] ?? null;
    check('Daftar hasil santri tanpa nilai (hanya penanda sudah dikerjakan)', $st === 200 && $mine !== null && !array_key_exists('nilai', $mine) && !array_key_exists('jumlah_benar', $mine), "status $st");
    [$st] = http('POST', "$base/sessions/suspend_and_submit.php", ['session_id' => $sessionId, 'violation_type' => 'EXIT_FULLSCREEN'], $s);
    $susp = $pdo->query("SELECT status FROM users WHERE id = $santriUser")->fetchColumn();
    check('Keluar layar penuh sesudah submit tidak men-suspend akun', $st === 200 && $susp !== 'suspended', "status $st, user $susp");


    echo PHP_EOL . "Data pengguna" . PHP_EOL;
    [$st] = http('GET', "$base/users/manage.php", null, $s);
    check('Santri tidak bisa melihat daftar user', $st === 403, "status $st");
    [$st] = http('GET', "$base/users/violations.php?user_id=$santriUser", null, $s);
    check('Santri tidak bisa melihat pelanggaran', $st === 403, "status $st");
    [$st] = http('PUT', "$base/users/manage.php", ['id' => $adminUser, 'password' => 'diretas123'], $g);
    check('Guru tidak bisa ganti password super admin', $st === 403, "status $st");
    [$st] = http('POST', "$base/academic/master.php", ['type' => 'class', 'tingkat' => '1', 'name' => 'x'], $g);
    check('Guru tidak bisa mengubah data master', $st === 403, "status $st");
    echo PHP_EOL . "Data master (super admin)" . PHP_EOL;
    $a = [];
    http('POST', "$base/auth/login.php", ['identifier' => "{$tag}_admin", 'password' => $pw], $a);

    echo PHP_EOL . "Dashboard & pemantauan" . PHP_EOL;
    [$st, $res] = http('GET', "$base/admin/summary.php", null, $a);
    check('Ringkasan dashboard untuk super admin', $st === 200 && array_key_exists('perlu_koreksi', $res['data'] ?? []) && ($res['data']['bisa_kelola_akun'] ?? false) === true, "status $st");
    [$st, $res] = http('GET', "$base/admin/summary.php", null, $g);
    check('Ringkasan guru tanpa data akun', $st === 200 && ($res['data']['bisa_kelola_akun'] ?? true) === false && ($res['data']['reset_password'] ?? -1) === 0, "status $st");
    [$st] = http('GET', "$base/admin/summary.php", null, $s);
    check('Santri tidak bisa melihat ringkasan dashboard', $st === 403, "status $st");
    [$st, $res] = http('GET', "$base/exams/monitor.php?exam_id=$examOpen", null, $a);
    $mon = array_values(array_filter($res['data']['santri'] ?? [], fn($r) => (int) $r['student_id'] === $studentId))[0] ?? [];
    check('Pantau ujian menampilkan santri peserta & jumlah soal', $st === 200 && ($res['data']['total_soal'] ?? 0) === 2 && in_array($mon['status'] ?? '', ['mengerjakan', 'selesai'], true), "status $st, " . ($mon['status'] ?? '-'));
    $monClass = (int) $pdo->query("SELECT class_id FROM students WHERE id = $studentId")->fetchColumn();
    [$st, $res] = http('GET', "$base/exams/monitor.php", null, $a);
    check('Pantau: daftar kelas yang sedang ujian', $st === 200 && in_array($monClass, array_map(fn($k) => (int) $k['id'], $res['data']['kelas'] ?? []), true), "status $st");
    [$st, $res] = http('GET', "$base/exams/monitor.php?class_id=$monClass", null, $a);
    $monK = array_values(array_filter($res['data']['santri'] ?? [], fn($r) => (int) $r['student_id'] === $studentId))[0] ?? [];
    check('Pantau per kelas menampilkan santri & ujiannya', $st === 200 && (int) ($monK['exam_id'] ?? 0) === $examOpen && in_array($examOpen, array_map(fn($u) => (int) $u['id'], $res['data']['ujian'] ?? []), true), "status $st");
    [$st, $res] = http('GET', "$base/exams/monitor.php?class_id=$monClass", null, $g);
    check('Pantau per kelas: guru tidak melihat ujian tanpa akses', $st === 200 && !in_array($examOpen, array_map(fn($u) => (int) $u['id'], $res['data']['ujian'] ?? []), true), "status $st");
    [$st] = http('GET', "$base/exams/monitor.php?class_id=$monClass", null, $s);
    check('Santri tidak bisa memantau per kelas', $st === 403, "status $st");
    [$st] = http('GET', "$base/exams/monitor.php?exam_id=$examOpen", null, $g);
    check('Guru tidak bisa memantau ujian milik orang lain', $st === 403, "status $st");
    [$st] = http('GET', "$base/exams/monitor.php?exam_id=$examOpen", null, $s);
    check('Santri tidak bisa memantau ujian', $st === 403, "status $st");
    [$st, $res] = http('GET', "$base/exams/manage.php", null, $s);
    check('Data alur ujian (jumlah soal/koreksi) tidak dikirim ke santri', $st === 200 && !str_contains(json_encode($res), 'perlu_koreksi'), "status $st");
    $answersBefore = (int) $pdo->query("SELECT COUNT(*) FROM exam_answers a JOIN exam_sessions x ON x.id = a.session_id WHERE x.exam_id = $examOpen")->fetchColumn();
    [$st] = http('POST', "$base/exams/questions.php", ['exam_id' => $examOpen, 'questions' => []], $a);
    $answersAfter = (int) $pdo->query("SELECT COUNT(*) FROM exam_answers a JOIN exam_sessions x ON x.id = a.session_id WHERE x.exam_id = $examOpen")->fetchColumn();
    check('Simpan ulang soal ditolak bila sudah ada peserta (jawaban aman)', $st === 409 && $answersBefore > 0 && $answersAfter === $answersBefore, "status $st, jawaban $answersBefore -> $answersAfter");
    [$st] = http('DELETE', "$base/exams/questions.php?id=$qid", null, $a);
    check('Hapus soal ditolak bila sudah ada peserta', $st === 409, "status $st");

    echo PHP_EOL . "Koreksi per soal, tambah waktu, duplikat & pulihkan" . PHP_EOL;
    $esaiId = (int) $pdo->query("SELECT id FROM questions WHERE exam_id = $examOpen AND tipe = 'esai'")->fetchColumn();
    $pdo->prepare('UPDATE exam_answers SET answer_text = ?, graded_by = NULL WHERE session_id = ? AND question_id = ?')->execute(['Jawaban esai santri', $sessionId, $esaiId]);
    [$st, $res] = http('GET', "$base/sessions/grading.php?exam_id=$examOpen", null, $a);
    $soalEsai = array_values(array_filter($res['data']['soal'] ?? [], fn($q) => (int) $q['id'] === $esaiId))[0] ?? [];
    check('Koreksi per soal menampilkan jawaban esai yang belum dinilai', $st === 200 && ($soalEsai['belum_dinilai'] ?? 0) === 1 && ($soalEsai['jawaban'][0]['jawaban'] ?? '') === 'Jawaban esai santri', "status $st");
    [$st] = http('POST', "$base/sessions/grading.php", ['exam_id' => $examOpen, 'question_id' => $esaiId, 'grades' => [['session_id' => $sessionId, 'poin' => 50]]], $g);
    check('Guru tidak bisa mengoreksi ujian milik orang lain', $st === 403, "status $st");
    [$st] = http('GET', "$base/sessions/grading.php?exam_id=$examOpen", null, $s);
    check('Santri tidak bisa membuka koreksi', $st === 403, "status $st");
    [$st] = http('POST', "$base/sessions/grading.php", ['exam_id' => $examOpen, 'question_id' => $esaiId, 'grades' => [['session_id' => $sessionId, 'poin' => 50]]], $a);
    $poinEsai = (float) $pdo->query("SELECT poin_diperoleh FROM exam_answers WHERE session_id = $sessionId AND question_id = $esaiId")->fetchColumn();
    $hasil = $pdo->query("SELECT r.nilai, s.status FROM exam_results r JOIN exam_sessions s ON s.id = r.session_id WHERE r.session_id = $sessionId")->fetch();
    check('Nilai esai dibatasi poin maksimal & hasil dihitung ulang', $st === 200 && $poinEsai === 30.0 && (float) ($hasil['nilai'] ?? 0) === 40.0 && ($hasil['status'] ?? '') === 'graded', "status $st, poin $poinEsai, nilai " . ($hasil['nilai'] ?? '-'));

    [$st] = http('POST', "$base/exams/monitor.php", ['action' => 'add_time', 'exam_id' => $examOpen, 'student_id' => $studentId, 'menit' => 5], $a);
    check('Tambah waktu ditolak untuk santri yang sudah mengumpulkan', $st === 409, "status $st");
    [$st] = http('POST', "$base/exams/monitor.php", ['action' => 'reopen', 'exam_id' => $examOpen, 'student_id' => $studentId, 'menit' => 15], $s);
    check('Santri tidak bisa membuka lagi ujian', $st === 403, "status $st");
    [$st, $res] = http('POST', "$base/exams/monitor.php", ['action' => 'reopen', 'exam_id' => $examOpen, 'student_id' => $studentId, 'menit' => 15], $a);
    $sess = $pdo->query("SELECT status FROM exam_sessions WHERE id = $sessionId")->fetchColumn();
    $sisaResult = (int) $pdo->query("SELECT COUNT(*) FROM exam_results WHERE session_id = $sessionId")->fetchColumn();
    check('Buka lagi: sesi aktif kembali dengan sisa waktu 15 menit', $st === 200 && $sess === 'in_progress' && $sisaResult === 1 && abs(($res['data']['sisa_detik'] ?? 0) - 900) <= 5, "status $st, sesi $sess, sisa " . ($res['data']['sisa_detik'] ?? '-'));
    [$st, $res] = http('POST', "$base/exams/monitor.php", ['action' => 'add_time', 'exam_id' => $examOpen, 'student_id' => $studentId, 'menit' => 5], $a);
    [$st2, $res2] = http('GET', "$base/sessions/time.php?session_id=$sessionId", null, $s);
    check('Tambah waktu 5 menit terlihat oleh santri', $st === 200 && $st2 === 200 && abs(($res2['data']['remaining_seconds'] ?? 0) - 1200) <= 5, "status $st/$st2, sisa " . ($res2['data']['remaining_seconds'] ?? '-'));
    [$st] = http('POST', "$base/sessions/save_answer.php", ['session_id' => $sessionId, 'question_id' => $qid, 'selected_option_ids' => [$correctOpt]], $s);
    check('Setelah dibuka lagi santri bisa menyimpan jawaban', $st === 200, "status $st");
    [$st] = http('GET', "$base/sessions/time.php?session_id=$sessionId", null, $g);
    check('Sisa waktu sesi santri lain tidak bisa dibaca', $st === 403, "status $st");
    gradeSession($pdo, $sessionId); // kembalikan ke keadaan "sudah dikumpulkan"

    // Ujian susulan: santri belum ikut ujian yang jadwalnya sudah lewat
    $examEnded = $mkExam('Ujian sudah berakhir', 'aktif', $classA, '-3 hours', '-2 hours');
    [$st, $res] = http('GET', "$base/exams/monitor.php?class_id=$monClass", null, $a);
    $rowEnded = array_values(array_filter($res['data']['semua'] ?? [], fn($r) => (int) $r['exam_id'] === $examEnded && (int) $r['student_id'] === $studentId))[0] ?? [];
    check('Pantau per kelas tetap menampilkan ujian yang sudah berakhir', $st === 200 && ($rowEnded['status'] ?? '') === 'belum_mulai' && ($rowEnded['berakhir'] ?? false) === true, "status $st");
    [$st] = http('POST', "$base/sessions/start.php", ['exam_id' => $examEnded], $s);
    check('Santri tidak bisa memulai ujian yang jadwalnya sudah lewat', $st === 403, "status $st");
    [$st] = http('POST', "$base/exams/monitor.php", ['action' => 'open_late', 'exam_id' => $examEnded, 'student_id' => $studentId, 'menit' => 20], $s);
    check('Santri tidak bisa membuka ujian susulan', $st === 403, "status $st");
    [$st] = http('POST', "$base/exams/monitor.php", ['action' => 'open_late', 'exam_id' => $examEnded, 'student_id' => $studentId, 'menit' => 20], $a);
    [$st2] = http('POST', "$base/exams/monitor.php", ['action' => 'open_late', 'exam_id' => $examEnded, 'student_id' => $studentId, 'menit' => 20], $a);
    check('Buka ujian susulan berhasil, tidak bisa dua kali', $st === 200 && $st2 === 409, "status $st/$st2");
    sleep(2);
    [$st, $res] = http('POST', "$base/sessions/start.php", ['exam_id' => $examEnded], $s);
    $lateSid = (int) ($res['data']['session_id'] ?? 0);
    check('Ujian susulan: waktu 20 menit penuh mulai saat santri masuk', $st === 200 && abs(($res['data']['remaining_seconds'] ?? 0) - 1200) <= 3, "status $st, sisa " . ($res['data']['remaining_seconds'] ?? '-'));
    [$st, $res] = http('GET', "$base/sessions/time.php?session_id=$lateSid", null, $s);
    check('Ujian susulan: sisa waktu tetap setelah masuk', $st === 200 && abs(($res['data']['remaining_seconds'] ?? 0) - 1200) <= 3, "status $st, sisa " . ($res['data']['remaining_seconds'] ?? '-'));
    [$st] = http('GET', "$base/exams/questions.php?exam_id=$examEnded", null, $s);
    check('Ujian susulan: santri bisa membuka soalnya', $st === 200, "status $st");

    [$st] = http('POST', "$base/exams/manage.php", ['action' => 'duplicate', 'id' => $examOpen], $g);
    check('Guru tidak bisa menduplikat ujian milik orang lain', $st === 403, "status $st");
    [$st, $res] = http('POST', "$base/exams/manage.php", ['action' => 'duplicate', 'id' => $examOpen, 'class_ids' => [$classB], 'tipe' => 'SAS'], $a);
    $dupId = (int) ($res['data']['id'] ?? 0);
    if ($dupId > 0) {
        $created['exams'][] = $dupId;
    }
    $dup = $pdo->query("SELECT status, tipe, (SELECT COUNT(*) FROM questions WHERE exam_id = $dupId) AS soal,
        (SELECT COUNT(*) FROM question_options o JOIN questions q ON q.id = o.question_id WHERE q.exam_id = $dupId) AS opsi,
        (SELECT COUNT(*) FROM exam_sessions WHERE exam_id = $dupId) AS sesi,
        (SELECT GROUP_CONCAT(class_id) FROM exam_classes WHERE exam_id = $dupId) AS kelas FROM exams WHERE id = $dupId")->fetch();
    $opsiAsal = (int) $pdo->query("SELECT COUNT(*) FROM question_options o JOIN questions q ON q.id = o.question_id WHERE q.exam_id = $examOpen")->fetchColumn();
    check('Duplikat ujian menyalin soal & opsi sebagai draft untuk kelas baru', $st === 200 && $dup && $dup['status'] === 'draft' && $dup['tipe'] === 'SAS' && (int) $dup['soal'] === 2 && (int) $dup['opsi'] === $opsiAsal && (int) $dup['sesi'] === 0 && $dup['kelas'] === (string) $classB, "status $st");

    http('DELETE', "$base/exams/manage.php?id=$dupId", null, $a);
    [$st, $res] = http('GET', "$base/exams/manage.php?deleted=1", null, $a);
    check('Ujian terhapus muncul di daftar pulihkan', $st === 200 && in_array($dupId, array_map(fn($r) => (int) $r['id'], $res['data'] ?? []), true), "status $st");
    [$st] = http('GET', "$base/exams/manage.php?deleted=1", null, $g);
    [$st2] = http('POST', "$base/exams/manage.php", ['action' => 'restore', 'id' => $dupId], $g);
    check('Guru tidak bisa melihat/memulihkan ujian terhapus', $st === 403 && $st2 === 403, "status $st/$st2");
    [$st] = http('POST', "$base/exams/manage.php", ['action' => 'restore', 'id' => $dupId], $a);
    $delAt = $pdo->query("SELECT deleted_at FROM exams WHERE id = $dupId")->fetchColumn();
    check('Admin bisa memulihkan ujian terhapus', $st === 200 && $delAt === null, "status $st");
    [$st, $res] = http('POST', "$base/academic/master.php", ['type' => 'subject', 'kode' => substr($tag, -8), 'name' => "Mapel baru $tag"], $a);
    $newSubject = (int) ($res['data']['id'] ?? 0);
    if ($newSubject > 0) {
        $created['subjects'][] = $newSubject;
    }
    check('Tambah mapel', $st === 200 && $newSubject > 0, "status $st");
    [$st] = http('PUT', "$base/academic/master.php", ['type' => 'subject', 'id' => $newSubject, 'kode' => substr($tag, -8), 'name' => "Mapel ubah $tag"], $a);
    $name = $pdo->query("SELECT name FROM subjects WHERE id = $newSubject")->fetchColumn();
    check('Ubah mapel', $st === 200 && $name === "Mapel ubah $tag", "status $st");
    [$st] = http('DELETE', "$base/academic/master.php", ['type' => 'subject', 'id' => $newSubject], $a);
    check('Hapus mapel', $st === 200, "status $st");
    [$st] = http('DELETE', "$base/academic/master.php", ['type' => 'class', 'id' => $classA], $a);
    check('Kelas yang masih ada santrinya tidak bisa dihapus', $st === 409, "status $st");

    echo PHP_EOL . "User & role" . PHP_EOL;
    [$st, $res] = http('GET', "$base/users/manage.php", null, $a);
    $row = current(array_filter($res['data'] ?? [], fn($r) => (int) $r['id'] === $santriUser)) ?: [];
    check('Daftar user memuat kelas & status online', $st === 200 && ($row['kelas'] ?? null) === "$tag-A" && array_key_exists('is_online', $row), "status $st");
    [$st] = http('POST', "$base/users/manage.php", ['role' => 'santri', 'nama_lengkap' => 'Duplikat', 'email' => "{$tag}_santri@test.local", 'username' => "{$tag}_dup"], $a);
    check('Email ganda ditolak', $st === 409, "status $st");
    $ad = [];
    [$st] = http('POST', "$base/auth/login.php", ['identifier' => "{$tag}_adm", 'password' => $pw], $ad);
    check('Admin bisa login', $st === 200, "status $st");
    [$st] = http('PUT', "$base/users/manage.php", ['id' => $santriUser, 'nis' => "{$tag}_nisx"], $g);
    check('Guru tidak bisa mengubah data santri', $st === 403, "status $st");
    [$st] = http('PUT', "$base/users/manage.php", ['id' => $santriUser, 'nis' => "{$tag}_nis2", 'class_id' => $classB], $ad);
    $stu = $pdo->query("SELECT nis, class_id FROM students WHERE user_id = $santriUser")->fetch();
    check('Admin bisa ubah NIS & kelas santri', $st === 200 && $stu['nis'] === "{$tag}_nis2" && (int) $stu['class_id'] === $classB, "status $st");
    $pdo->prepare('UPDATE students SET class_id = ? WHERE user_id = ?')->execute([$classA, $santriUser]);
    [$st] = http('PUT', "$base/users/manage.php", ['action' => 'bulk_status', 'status' => 'suspended', 'ids' => [$santriUser]], $g);
    check('Guru tidak bisa aksi massal', $st === 403, "status $st");
    [$st] = http('PUT', "$base/users/manage.php", ['action' => 'bulk_status', 'status' => 'suspended', 'ids' => [$santriUser, $guruUser, $adminUser]], $a);
    $statuses = $pdo->query("SELECT id, status FROM users WHERE id IN ($santriUser, $guruUser, $adminUser)")->fetchAll(PDO::FETCH_KEY_PAIR);
    check('Super admin bisa suspend massal (kecuali dirinya)', $st === 200 && $statuses[$santriUser] === 'suspended' && $statuses[$guruUser] === 'suspended' && $statuses[$adminUser] === 'active', "status $st");
    $pdo->exec("UPDATE users SET status = 'active' WHERE id IN ($santriUser, $guruUser)");
    [$st] = http('PUT', "$base/users/manage.php", ['id' => $adminUser, 'status' => 'suspended'], $a);
    check('Tidak bisa suspend akun sendiri', $st === 400, "status $st");
    $tmpUser = $mkUser('hapus', 'santri');
    [$st] = http('DELETE', "$base/users/manage.php", ['ids' => [$tmpUser]], $a);
    $deleted = $pdo->query("SELECT deleted_at FROM users WHERE id = $tmpUser")->fetchColumn();
    check('Super admin bisa hapus massal', $st === 200 && $deleted !== null, "status $st");

    echo PHP_EOL . "Hak akses Admin" . PHP_EOL;
    [$st] = http('PUT', "$base/users/manage.php", ['id' => $adminUser, 'password' => 'diretas123'], $ad);
    check('Admin tidak bisa mengubah akun Super Admin', $st === 403, "status $st");
    [$st] = http('POST', "$base/users/manage.php", ['roles' => ['admin'], 'nama_lengkap' => 'Calon Admin', 'username' => "{$tag}_calon"], $ad);
    check('Admin tidak bisa membuat akun Admin', $st === 403, "status $st");
    [$st] = http('PUT', "$base/users/manage.php", ['action' => 'bulk_status', 'status' => 'suspended', 'ids' => [$santriUser, $adminUser]], $ad);
    check('Admin tidak bisa suspend massal yang berisi Super Admin', $st === 403, "status $st");
    [$st] = http('POST', "$base/academic/master.php", ['type' => 'subject', 'kode' => substr($tag, -7) . 'x', 'name' => "Mapel admin $tag"], $ad);
    $adminSubject = (int) $pdo->query("SELECT id FROM subjects WHERE name = 'Mapel admin $tag'")->fetchColumn();
    if ($adminSubject > 0) {
        $created['subjects'][] = $adminSubject;
    }
    check('Admin bisa mengelola data master', $st === 200 && $adminSubject > 0, "status $st");
    [$st] = http('GET', "$base/audit/list.php", null, $ad);
    check('Admin tidak bisa melihat log aktivitas', $st === 403, "status $st");

    echo PHP_EOL . "Satu orang beberapa role" . PHP_EOL;
    [$st, $res] = http('POST', "$base/users/manage.php", ['roles' => ['guru', 'santri'], 'primary_role' => 'guru', 'nama_lengkap' => "Multi $tag", 'username' => "{$tag}_multi", 'nis' => "{$tag}_mnis", 'class_id' => $classA, 'password' => $pw], $ad);
    $multiUser = (int) ($res['data']['id'] ?? 0);
    if ($multiUser > 0) {
        $created['users'][] = $multiUser;
        $pdo->prepare('UPDATE users SET must_change_password = 0 WHERE id = ?')->execute([$multiUser]);
    }
    $mr = $pdo->query("SELECT GROUP_CONCAT(role ORDER BY role) FROM user_roles WHERE user_id = $multiUser")->fetchColumn();
    $hasRows = (int) $pdo->query("SELECT (SELECT COUNT(*) FROM students WHERE user_id = $multiUser) + (SELECT COUNT(*) FROM teachers WHERE user_id = $multiUser)")->fetchColumn();
    check('Admin bisa membuat user guru + santri', $st === 200 && $mr === 'guru,santri' && $hasRows === 2, "status $st, roles $mr");
    $m = [];
    [$st, $res] = http('POST', "$base/auth/login.php", ['identifier' => "{$tag}_multi", 'password' => $pw], $m);
    check('Login memakai role utama & daftar role', $st === 200 && ($res['data']['user']['role'] ?? '') === 'guru' && ($res['data']['user']['roles'] ?? []) === ['guru', 'santri'], "status $st");
    [$st] = http('GET', "$base/users/manage.php?role=santri", null, $m);
    check('Sebagai guru: bisa lihat daftar santri', $st === 200, "status $st");
    [$st, $res] = http('POST', "$base/auth/switch_role.php", ['role' => 'santri'], $m);
    check('Beralih ke role santri', $st === 200 && ($res['data']['user']['role'] ?? '') === 'santri', "status $st");
    [$st] = http('GET', "$base/users/manage.php?role=santri", null, $m);
    [$st2, $res] = http('GET', "$base/exams/manage.php", null, $m);
    $ids = array_map(fn($e) => (int) $e['id'], $res['data'] ?? []);
    check('Sebagai santri: akses staf ditolak, ujian kelasnya terlihat', $st === 403 && $st2 === 200 && in_array($examOpen, $ids, true) && !in_array($examDraft, $ids, true), "status $st / $st2");
    [$st] = http('POST', "$base/auth/switch_role.php", ['role' => 'admin'], $m);
    check('Tidak bisa beralih ke role yang tidak dimiliki', $st === 403, "status $st");
    [$st] = http('PUT', "$base/users/manage.php", ['id' => $multiUser, 'roles' => ['guru', 'admin'], 'primary_role' => 'admin'], $ad);
    check('Admin tidak bisa memberi role Admin', $st === 403, "status $st");
    [$st] = http('PUT', "$base/users/manage.php", ['id' => $multiUser, 'roles' => ['admin', 'guru'], 'primary_role' => 'admin'], $a);
    $mr = $pdo->query("SELECT GROUP_CONCAT(role ORDER BY role) FROM user_roles WHERE user_id = $multiUser")->fetchColumn();
    $primary = $pdo->query("SELECT role FROM users WHERE id = $multiUser")->fetchColumn();
    check('Super Admin bisa mengubah role (admin + guru, utama admin)', $st === 200 && $mr === 'admin,guru' && $primary === 'admin', "status $st, roles $mr, utama $primary");
    [$st] = http('GET', "$base/exams/manage.php", null, $m);
    check('Role yang dicabut (santri) langsung tidak berlaku', $st === 200);
    [, $res] = http('GET', "$base/auth/me.php", null, $m);
    check('Sesi lama jatuh ke role yang masih dimiliki', in_array($res['data']['user']['role'] ?? '', ['admin', 'guru'], true), 'role ' . ($res['data']['user']['role'] ?? '?'));

    echo PHP_EOL . "Menambah role ke akun sendiri" . PHP_EOL;
    [$st] = http('PUT', "$base/users/manage.php", ['id' => $adminUser, 'roles' => ['super_admin', 'guru'], 'primary_role' => 'super_admin'], $a);
    $mr = $pdo->query("SELECT GROUP_CONCAT(role ORDER BY role) FROM user_roles WHERE user_id = $adminUser")->fetchColumn();
    $hasTeacher = (int) $pdo->query("SELECT COUNT(*) FROM teachers WHERE user_id = $adminUser")->fetchColumn();
    check('Super Admin bisa menambah role Guru ke dirinya', $st === 200 && $mr === 'super_admin,guru' && $hasTeacher === 1, "status $st, roles $mr");
    [$st] = http('PUT', "$base/users/manage.php", ['id' => $adminUser, 'roles' => ['guru']], $a);
    check('Super Admin tidak bisa mencabut role Super Admin sendiri', $st === 400, "status $st");
    [$st, $res] = http('POST', "$base/auth/switch_role.php", ['role' => 'guru'], $a);
    check('Super Admin bisa beralih ke role Guru', $st === 200 && ($res['data']['user']['role'] ?? '') === 'guru', "status $st");
    http('POST', "$base/auth/switch_role.php", ['role' => 'super_admin'], $a);
    [$st] = http('PUT', "$base/users/manage.php", ['id' => $staffAdmin, 'roles' => ['admin', 'guru']], $ad);
    $mr = $pdo->query("SELECT GROUP_CONCAT(role ORDER BY role) FROM user_roles WHERE user_id = $staffAdmin")->fetchColumn();
    check('Admin bisa menambah role Guru ke dirinya', $st === 200 && $mr === 'admin,guru', "status $st, roles $mr");
    [$st] = http('PUT', "$base/users/manage.php", ['id' => $staffAdmin, 'roles' => ['guru']], $ad);
    check('Admin tidak bisa mencabut role Admin sendiri', $st === 400, "status $st");
    [$st] = http('PUT', "$base/users/manage.php", ['id' => $staffAdmin, 'roles' => ['admin', 'guru', 'super_admin']], $ad);
    check('Admin tidak bisa menjadikan dirinya Super Admin', $st === 403, "status $st");

    echo PHP_EOL . "Guru hanya mengelola miliknya" . PHP_EOL;
    [, $res] = http('GET', "$base/exams/manage.php", null, $g);
    $ids = array_map(fn($e) => (int) $e['id'], $res['data'] ?? []);
    check('Guru tidak melihat ujian milik orang lain', !in_array($examOpen, $ids, true) && !in_array($examDraft, $ids, true));
    [$st] = http('PUT', "$base/exams/manage.php", ['id' => $examOpen, 'subject_id' => $subjectId, 'class_ids' => [$classA], 'judul' => 'Diubah guru'], $g);
    check('Guru tidak bisa mengubah ujian orang lain', $st === 403, "status $st");
    [$st] = http('GET', "$base/exams/questions.php?exam_id=$examOpen", null, $g);
    check('Guru tidak bisa melihat soal & kunci ujian orang lain', $st === 403, "status $st");
    [$st] = http('GET', "$base/sessions/results.php?session_id=$sessionId", null, $g);
    check('Guru tidak bisa melihat/mengoreksi hasil ujian orang lain', $st === 403, "status $st");
    [$st, $res] = http('POST', "$base/exams/manage.php", ['subject_id' => $subjectId, 'judul' => "Ujian guru $tag", 'class_ids' => [$classA], 'created_by' => $adminUser], $g);
    $guruExam = (int) ($res['data']['id'] ?? 0);
    if ($guruExam > 0) {
        $created['exams'][] = $guruExam;
    }
    $owner = (int) $pdo->query("SELECT created_by FROM exams WHERE id = $guruExam")->fetchColumn();
    check('Ujian buatan guru otomatis miliknya', $st === 200 && $owner === $guruUser, "status $st, pemilik $owner");

    // Guru pengampu & akses lewat mapel yang diampu
    $guruTeacherId = (int) $pdo->query("SELECT id FROM teachers WHERE user_id = $guruUser")->fetchColumn();
    $origOwner = (int) $pdo->query("SELECT created_by FROM exams WHERE id = $examOpen")->fetchColumn();
    if ($guruExam > 0) {
        http('PUT', "$base/exams/manage.php", ['id' => $guruExam, 'teacher_id' => $guruTeacherId + 999999], $g);
        $own2 = (int) $pdo->query("SELECT created_by FROM exams WHERE id = $guruExam")->fetchColumn();
        check('Guru tidak bisa mengganti guru pengampu', $own2 === $guruUser, "pemilik $own2");
    }
    [$st] = http('PUT', "$base/exams/manage.php", ['id' => $examOpen, 'teacher_id' => $guruTeacherId], $a);
    $own3 = (int) $pdo->query("SELECT created_by FROM exams WHERE id = $examOpen")->fetchColumn();
    [$st2] = http('GET', "$base/exams/questions.php?exam_id=$examOpen", null, $g);
    check('Admin bisa menetapkan guru pengampu; guru lalu bisa membuka soalnya', $st === 200 && $own3 === $guruUser && $st2 === 200, "status $st/$st2, pemilik $own3");
    $pdo->prepare('UPDATE exams SET created_by = ? WHERE id = ?')->execute([$origOwner, $examOpen]);
    [$st] = http('PUT', "$base/users/manage.php", ['id' => $guruUser, 'action' => 'update_subjects', 'subject_ids' => [$subjectId]], $g);
    $selfSubj = (int) $pdo->query("SELECT COUNT(*) FROM teacher_subjects WHERE teacher_id = $guruTeacherId")->fetchColumn();
    check('Guru tidak bisa mengatur mapelnya sendiri (mapel memberi akses ujian)', $st === 403 && $selfSubj === 0, "status $st");
    $pdo->prepare('INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)')->execute([$guruTeacherId, $subjectId]);
    [$st] = http('GET', "$base/exams/questions.php?exam_id=$examOpen", null, $g);
    [, $res] = http('GET', "$base/exams/manage.php", null, $g);
    $ids = array_map(fn($e) => (int) $e['id'], $res['data'] ?? []);
    [$st3] = http('GET', "$base/sessions/results.php?session_id=$sessionId", null, $g);
    check('Guru otomatis mengakses ujian mapel yang ia ampu (soal, daftar, hasil)', $st === 200 && in_array($examOpen, $ids, true) && $st3 === 200, "status $st/$st3");
    $pdo->prepare('DELETE FROM teacher_subjects WHERE teacher_id = ? AND subject_id = ?')->execute([$guruTeacherId, $subjectId]);
    [$st] = http('GET', "$base/exams/questions.php?exam_id=$examOpen", null, $g);
    check('Tanpa mapel yang diampu, akses guru ke ujian itu dicabut lagi', $st === 403, "status $st");

    echo PHP_EOL . "Nilai praktek (mapel IT)" . PHP_EOL;
    [$st] = http('GET', "$base/sessions/praktek.php?exam_id=$examOpen", null, $a);
    check('Nilai praktek ditolak untuk mapel selain IT', $st === 400, "status $st");
    $itSubject = (int) $pdo->query("SELECT id FROM subjects WHERE UPPER(TRIM(kode)) = 'IT' LIMIT 1")->fetchColumn();
    if ($itSubject === 0) {
        $pdo->exec("INSERT INTO subjects (kode, name) VALUES ('IT', 'IT')");
        $itSubject = (int) $pdo->lastInsertId();
        $created['subjects'][] = $itSubject;
    }
    $pdo->prepare('INSERT INTO exams (subject_id, semester_id, created_by, judul, durasi, tanggal, jam_mulai, jam_selesai, status) VALUES (?, ?, ?, ?, 60, CURDATE(), ?, ?, ?)')
        ->execute([$itSubject, $semesterId, $adminUser, "Ujian IT $tag", date('H:i:s', strtotime('-30 minutes')), date('H:i:s', strtotime('+90 minutes')), 'aktif']);
    $examIt = (int) $pdo->lastInsertId();
    $created['exams'][] = $examIt;
    $pdo->prepare('INSERT INTO exam_classes (exam_id, class_id) VALUES (?, ?)')->execute([$examIt, $classA]);
    $pdo->prepare("INSERT INTO questions (exam_id, tipe, pertanyaan, poin, urutan) VALUES (?, 'pg', 'IT?', 10, 1)")->execute([$examIt]);
    $qIt = (int) $pdo->lastInsertId();
    $pdo->prepare('INSERT INTO question_options (question_id, teks_opsi, is_correct, urutan) VALUES (?, ?, 1, 1)')->execute([$qIt, 'Ya']);
    $optIt = (int) $pdo->lastInsertId();
    $pdo->prepare("INSERT INTO questions (exam_id, tipe, pertanyaan, kunci_text, poin, urutan) VALUES (?, 'isian', 'Singkatan?', 'cpu', 20, 2)")->execute([$examIt]);
    $qIt2 = (int) $pdo->lastInsertId();
    [, $res] = http('POST', "$base/sessions/start.php", ['exam_id' => $examIt], $s);
    $sessIt = (int) ($res['data']['session_id'] ?? 0);
    [$st] = http('POST', "$base/sessions/submit.php", ['session_id' => $sessIt, 'answers' => [
        ['question_id' => $qIt, 'selected_option_ids' => [$optIt]],
        ['question_id' => $qIt2, 'answer_text' => 'CPU'],
    ]], $s);
    check('Santri submit ujian IT (Pilgan 10 + Essai 20)', $st === 200 && $sessIt > 0, "status $st");
    [$st] = http('PUT', "$base/sessions/praktek.php", ['exam_id' => $examIt, 'poin_praktek_maks' => 50, 'nilai' => [['session_id' => $sessIt, 'poin_praktek' => 60]]], $a);
    check('Nilai praktek melebihi poin maksimal ditolak', $st === 422, "status $st");
    [$st, $res] = http('PUT', "$base/sessions/praktek.php", ['exam_id' => $examIt, 'poin_praktek_maks' => 50, 'nilai' => [['session_id' => $sessIt, 'poin_praktek' => 45]]], $a);
    $rIt = $pdo->query("SELECT nilai, max_poin, poin_praktek, status FROM exam_results WHERE session_id = $sessIt")->fetch();
    check('Nilai akhir = Pilgan + Essai + Praktek (10 + 20 + 45 = 75 dari 80)', $st === 200 && (float) $rIt['nilai'] === 75.0 && (float) $rIt['max_poin'] === 80.0 && (float) $rIt['poin_praktek'] === 45.0, 'nilai ' . json_encode($rIt));
    $row = array_values(array_filter($res['data']['peserta'] ?? [], fn ($p) => (int) $p['session_id'] === $sessIt))[0] ?? [];
    check('Rincian nilai per bagian tersedia', (float) ($row['poin_pilgan'] ?? -1) === 10.0 && (float) ($row['poin_essai'] ?? -1) === 20.0, json_encode($row));
    [$st] = http('GET', "$base/sessions/praktek.php?exam_id=$examIt", null, $g);
    check('Guru tanpa akses tidak bisa melihat/mengisi nilai praktek', $st === 403, "status $st");
    [$st] = http('PUT', "$base/sessions/praktek.php", ['exam_id' => $examIt, 'nilai' => [['session_id' => $sessIt, 'poin_praktek' => 1]]], $s);
    check('Santri tidak bisa mengisi nilai praktek', $st === 403, "status $st");

    echo PHP_EOL . "Jawaban & nilai tidak boleh hilang" . PHP_EOL;
    [$st] = http('POST', "$base/exams/monitor.php", ['action' => 'reopen', 'exam_id' => $examIt, 'student_id' => $studentId, 'menit' => 10], $a);
    $prk = $pdo->query("SELECT poin_praktek FROM exam_results WHERE session_id = $sessIt")->fetchColumn();
    check('Buka lagi tidak menghapus nilai praktek', $st === 200 && (float) $prk === 45.0, "status $st, praktek " . var_export($prk, true));
    [$st] = http('POST', "$base/sessions/submit.php", ['session_id' => $sessIt, 'answers' => [['question_id' => $qIt, 'selected_option_ids' => [$optIt]]]], $s);
    $nIt = (float) $pdo->query("SELECT nilai FROM exam_results WHERE session_id = $sessIt")->fetchColumn();
    check('Kirim setelah dibuka lagi: nilai praktek tetap dihitung', $st === 200 && $nIt === 75.0, "status $st, nilai $nIt");

    $examLate = $mkExam('Ujian kiriman terlambat', 'aktif', $classA, '-30 minutes', '+90 minutes');
    $pdo->prepare("INSERT INTO questions (exam_id, tipe, pertanyaan, poin, urutan) VALUES (?, 'esai', 'Jelaskan A', 30, 1)")->execute([$examLate]);
    $qLate = (int) $pdo->lastInsertId();
    [, $res] = http('POST', "$base/sessions/start.php", ['exam_id' => $examLate], $s);
    $sLate = (int) ($res['data']['session_id'] ?? 0);
    $teks = fn () => $pdo->query("SELECT answer_text FROM exam_answers WHERE session_id = $sLate AND question_id = $qLate")->fetchColumn();
    $statusLate = fn () => (string) $pdo->query("SELECT status FROM exam_sessions WHERE id = $sLate")->fetchColumn();
    $kirim = function (string $t) use ($base, $sLate, $qLate, &$s): array {
        return http('POST', "$base/sessions/submit.php", ['session_id' => $sLate, 'answers' => [['question_id' => $qLate, 'answer_text' => $t]]], $s);
    };
    // Lewat jauh dari batas: tidak boleh pura-pura berhasil
    $pdo->exec("UPDATE exam_sessions SET started_at = NOW() - INTERVAL 80 MINUTE WHERE id = $sLate"); // batas lewat 20 menit
    [$st] = $kirim('jawaban telat');
    check('Kiriman lewat batas toleransi ditolak jujur (bukan "berhasil")', $st === 409 && $statusLate() === 'in_progress', "status $st, sesi " . $statusLate());
    // Dibuka lagi pengawas: kiriman ulang dari layar yang sama langsung diterima
    $pdo->exec("UPDATE exam_sessions SET resume_seconds = 600 WHERE id = $sLate");
    [$st] = $kirim('jawaban telat');
    check('Setelah dibuka lagi, kiriman ulang otomatis diterima', $st === 200 && $teks() === 'jawaban telat', "status $st, " . var_export($teks(), true));
    // Terlambat 5 menit karena jaringan: diterima
    $pdo->exec("UPDATE exam_sessions SET status = 'in_progress', submitted_at = NULL, resume_seconds = 0, extra_seconds = 0, started_at = NOW() - INTERVAL 65 MINUTE WHERE id = $sLate");
    [$st] = $kirim('jawaban jaringan lambat');
    check('Kiriman terlambat 5 menit karena jaringan tetap disimpan', $st === 200 && $teks() === 'jawaban jaringan lambat', "status $st, " . var_export($teks(), true));
    // Guru sudah mengoreksi; kiriman ulang tidak boleh mengubah apa pun
    http('POST', "$base/sessions/grading.php", ['exam_id' => $examLate, 'question_id' => $qLate, 'grades' => [['session_id' => $sLate, 'poin' => 25]]], $a);
    $nilaiLate = fn () => (float) $pdo->query("SELECT nilai FROM exam_results WHERE session_id = $sLate")->fetchColumn();
    [$st] = $kirim('jawaban jaringan lambat');
    check('Kiriman ulang yang sama tidak menghapus nilai esai dari guru', $st === 200 && $nilaiLate() === 25.0 && $statusLate() === 'graded', "status $st, nilai " . $nilaiLate());
    [$st] = $kirim('jawaban lain');
    check('Jawaban berbeda sesudah ujian selesai ditolak, nilai tetap', $st === 409 && $nilaiLate() === 25.0 && $teks() === 'jawaban jaringan lambat', "status $st, nilai " . $nilaiLate());
    // Buka lagi: esai yang tidak diubah tetap membawa poin dari guru
    http('POST', "$base/exams/monitor.php", ['action' => 'reopen', 'exam_id' => $examLate, 'student_id' => $studentId, 'menit' => 10], $a);
    check('Buka lagi: nilai & jawaban esai tetap ada sebelum santri masuk', $nilaiLate() === 25.0 && $teks() === 'jawaban jaringan lambat', 'nilai ' . $nilaiLate());
    $koreksi = function () use ($base, $examLate, &$a): array {
        [, $r] = http('GET', "$base/sessions/grading.php?exam_id=$examLate", null, $a);
        return $r['data']['soal'][0] ?? [];
    };
    $k = $koreksi();
    check('Buka lagi: santri tetap tampil di Koreksi beserta nilainya', (float) ($k['jawaban'][0]['poin'] ?? -1) === 25.0 && ($k['belum_dinilai'] ?? -1) === 0, json_encode($k['jawaban'] ?? null));
    http('POST', "$base/sessions/grading.php", ['exam_id' => $examLate, 'question_id' => $qLate, 'grades' => [['session_id' => $sLate, 'poin' => 25]]], $a);
    check('Koreksi guru tidak menutup ujian yang sedang dibuka lagi', $statusLate() === 'in_progress', $statusLate());
    [$st] = $kirim('jawaban jaringan lambat');
    check('Buka lagi: poin esai yang tidak diubah tidak hilang', $st === 200 && $nilaiLate() === 25.0 && $statusLate() === 'graded', "status $st, nilai " . $nilaiLate());
    http('POST', "$base/exams/monitor.php", ['action' => 'reopen', 'exam_id' => $examLate, 'student_id' => $studentId, 'menit' => 10], $a);
    [$st] = $kirim('jawaban diperbaiki');
    $k = $koreksi();
    check('Buka lagi: esai yang diubah ditandai belum dinilai, poin lama tetap sementara', $st === 200 && $nilaiLate() === 25.0 && $teks() === 'jawaban diperbaiki' && ($k['belum_dinilai'] ?? 0) === 1, "status $st, nilai " . $nilaiLate());
    // Poin Pilgan yang diubah manual oleh guru
    http('PUT', "$base/sessions/results.php", ['session_id' => $sessIt, 'grades' => [['question_id' => $qIt, 'poin_diperoleh' => 7]]], $a);
    http('POST', "$base/exams/monitor.php", ['action' => 'reopen', 'exam_id' => $examIt, 'student_id' => $studentId, 'menit' => 10], $a);
    [$st] = http('POST', "$base/sessions/submit.php", ['session_id' => $sessIt, 'answers' => [['question_id' => $qIt, 'selected_option_ids' => [$optIt]], ['question_id' => $qIt2, 'answer_text' => 'CPU']]], $s);
    $nIt = (float) $pdo->query("SELECT nilai FROM exam_results WHERE session_id = $sessIt")->fetchColumn();
    check('Buka lagi: Pilgan (7, diubah guru) + Essai 20 + Praktek 45 tetap utuh', $st === 200 && $nIt === 72.0, "status $st, nilai $nIt");

    echo PHP_EOL . "Reset ujian" . PHP_EOL;
    $pdo->prepare("INSERT INTO exam_violations (exam_id, student_id, violation_type, description) VALUES (?, ?, 'TAB_SWITCH', 'uji reset')")->execute([$examIt, $studentId]);
    $pdo->exec("UPDATE users SET status = 'suspended' WHERE id = $santriUser");
    [$st] = http('POST', "$base/exams/manage.php", ['action' => 'reset', 'id' => $examIt], $g);
    check('Guru tidak bisa mereset ujian', $st === 403, "status $st");
    [$st] = http('POST', "$base/exams/manage.php", ['action' => 'reset', 'id' => $examIt], $s);
    check('Santri tidak bisa mereset ujian', $st === 403, "status $st");
    [$st] = http('POST', "$base/exams/manage.php", ['action' => 'reset', 'id' => $examIt, 'student_ids' => []], $a);
    check('Reset sebagian tanpa santri dipilih ditolak', $st === 400 || $st === 422, "status $st");
    [$st, $res] = http('POST', "$base/exams/manage.php", ['action' => 'reset', 'id' => $examIt, 'student_ids' => [$studentId]], $a);
    $sisa = (int) $pdo->query("SELECT (SELECT COUNT(*) FROM exam_sessions WHERE exam_id = $examIt) + (SELECT COUNT(*) FROM exam_results WHERE exam_id = $examIt)
                               + (SELECT COUNT(*) FROM exam_answers WHERE session_id = $sessIt)")->fetchColumn();
    $userStatus = (string) $pdo->query("SELECT status FROM users WHERE id = $santriUser")->fetchColumn();
    check('Reset menghapus sesi, jawaban & nilai santri', $st === 200 && $sisa === 0 && ($res['data']['sesi_dihapus'] ?? 0) === 1, "status $st, sisa $sisa");
    $vReset = $pdo->query("SELECT COUNT(*) AS n, MIN(is_resolved) AS r FROM exam_violations WHERE exam_id = $examIt AND student_id = $studentId")->fetch();
    check('Reset TIDAK menghapus riwayat pelanggaran (ditandai sudah direset)', (int) $vReset['n'] === 1 && (int) $vReset['r'] === 1, json_encode($vReset));
    check('Reset mengaktifkan kembali akun yang tersuspend di ujian itu', $userStatus === 'active' && ($res['data']['santri_diaktifkan'] ?? 0) === 1, $userStatus);
    $s = [];
    http('POST', "$base/auth/login.php", ['identifier' => "{$tag}_santri", 'password' => $pw], $s);
    [$st, $res] = http('POST', "$base/sessions/start.php", ['exam_id' => $examIt], $s);
    check('Santri bisa mengerjakan lagi setelah reset', $st === 200 && (int) ($res['data']['session_id'] ?? 0) > 0, "status $st");
    [$st, $res] = http('GET', "$base/exams/monitor.php?exam_id=$examIt", null, $a);
    $monR = array_values(array_filter($res['data']['santri'] ?? [], fn($r) => (int) $r['student_id'] === $studentId))[0] ?? [];
    check('Pantau Ujian: pelanggaran yang sudah direset tidak dihitung lagi', $st === 200 && (int) ($monR['pelanggaran'] ?? -1) === 0 && ($monR['status'] ?? '') === 'mengerjakan', "status $st, " . json_encode($monR['pelanggaran'] ?? null) . ' ' . ($monR['status'] ?? '-'));

    echo PHP_EOL . "Riwayat pelanggaran" . PHP_EOL;
    $pdo->prepare("INSERT INTO exam_violations (exam_id, student_id, violation_type, description) VALUES (?, ?, 'EXIT_FULLSCREEN', 'uji riwayat guru')")->execute([$guruExam, $studentId]);
    [$st, $res] = http('GET', "$base/admin/violations.php?q=" . urlencode("{$tag}_nis"), null, $a);
    $vRows = $res['data']['rows'] ?? [];
    $vIt = array_values(array_filter($vRows, fn($r) => (int) $r['exam_id'] === $examIt))[0] ?? [];
    check('Super Admin melihat riwayat pelanggaran semua ujian', $st === 200 && count($vRows) === 2 && ($vIt['sudah_direset'] ?? null) === true
        && ($vIt['nama'] ?? '') === 'Uji santri' && ($vIt['kelas'] ?? '') === "$tag-A" && ($vIt['violation_type'] ?? '') === 'TAB_SWITCH' && ($vIt['description'] ?? '') === 'uji reset', "status $st, " . count($vRows) . ' baris');
    check('Pilihan saringan ujian & kelas ikut dikirim', in_array($examIt, array_map(fn($u) => (int) $u['id'], $res['data']['ujian'] ?? []), true)
        && in_array($classA, array_map(fn($k) => (int) $k['id'], $res['data']['kelas'] ?? []), true), 'opsi');
    [$st, $res] = http('GET', "$base/admin/violations.php?q=" . urlencode("{$tag}_nis") . "&exam_id=$examIt", null, $a);
    check('Saring per ujian', $st === 200 && count($res['data']['rows'] ?? []) === 1, "status $st");
    [$st, $res] = http('GET', "$base/admin/violations.php?q=" . urlencode("{$tag}_nis") . "&class_id=$classB", null, $a);
    check('Saring per kelas', $st === 200 && count($res['data']['rows'] ?? []) === 0, "status $st");
    [$st, $res] = http('GET', "$base/admin/violations.php?q=" . urlencode("{$tag}_nis") . '&status=aktif', null, $a);
    check('Saring hanya yang belum direset', $st === 200 && count($res['data']['rows'] ?? []) === 1 && (int) ($res['data']['rows'][0]['exam_id'] ?? 0) === $guruExam, "status $st");
    [$st, $res] = http('GET', "$base/admin/violations.php?q=" . urlencode("{$tag}_nis") . '&from=2000-01-01&to=2000-01-02', null, $a);
    check('Saring per tanggal', $st === 200 && count($res['data']['rows'] ?? []) === 0, "status $st");
    [$st, $res] = http('GET', "$base/admin/violations.php?q=" . urlencode("{$tag}_nis"), null, $ad);
    check('Admin melihat riwayat pelanggaran', $st === 200 && count($res['data']['rows'] ?? []) === 2, "status $st");
    [$st, $res] = http('GET', "$base/admin/violations.php?q=" . urlencode("{$tag}_nis"), null, $g);
    $gExams = array_map(fn($r) => (int) $r['exam_id'], $res['data']['rows'] ?? []);
    check('Guru hanya melihat pelanggaran di ujian yang ia ampu', $st === 200 && $gExams === [$guruExam]
        && !in_array($examIt, array_map(fn($u) => (int) $u['id'], $res['data']['ujian'] ?? []), true), "status $st, " . json_encode($gExams));
    [$st] = http('GET', "$base/admin/violations.php", null, $s);
    check('Santri tidak bisa melihat riwayat pelanggaran', $st === 403, "status $st");
    $sessBaru = (int) $pdo->query("SELECT id FROM exam_sessions WHERE exam_id = $examIt AND student_id = $studentId AND status = 'in_progress' ORDER BY id DESC LIMIT 1")->fetchColumn();
    [$st] = http('POST', "$base/sessions/suspend_and_submit.php", ['session_id' => $sessBaru, 'violation_type' => 'SCREEN_OFF_LIKELY', 'description' => 'Kemungkinan layar mati otomatis · ' . str_repeat('keterangan panjang ', 30)], $s);
    $vBaru = $pdo->query("SELECT violation_type, CHAR_LENGTH(description) AS n FROM exam_violations WHERE session_id = $sessBaru ORDER BY id DESC LIMIT 1")->fetch() ?: [];
    check('Pelanggaran dengan keterangan panjang tetap tercatat (dipotong 255 huruf)', $st === 200 && ($vBaru['violation_type'] ?? '') === 'SCREEN_OFF_LIKELY' && (int) ($vBaru['n'] ?? 0) === 255, "status $st, " . json_encode($vBaru));
    [$st, $res] = http('POST', "$base/exams/manage.php", ['action' => 'reset', 'id' => $examIt], $a);
    check('Reset semua santri', $st === 200 && (int) $pdo->query("SELECT COUNT(*) FROM exam_sessions WHERE exam_id = $examIt")->fetchColumn() === 0, "status $st");
    [$st] = http('PUT', "$base/exams/manage.php", ['id' => $guruExam, 'subject_id' => $subjectId, 'class_ids' => [$classA], 'judul' => "Ujian guru ubah $tag"], $g);
    [$st2] = http('GET', "$base/exams/questions.php?exam_id=$guruExam", null, $g);
    check('Guru bisa mengubah ujian & soal miliknya', $st === 200 && $st2 === 200, "status $st / $st2");
    [$st] = http('PUT', "$base/exams/manage.php", ['id' => $guruExam, 'subject_id' => $subjectId, 'class_ids' => [$classA], 'judul' => "Ujian guru admin $tag"], $ad);
    check('Admin bisa mengubah ujian milik guru', $st === 200, "status $st");

    echo PHP_EOL . "Aktivasi & jadwal ujian (khusus Super Admin)" . PHP_EOL;
    [$st, $res] = http('POST', "$base/exams/manage.php", ['subject_id' => $subjectId, 'judul' => "Ujian aktif guru $tag", 'class_ids' => [$classA], 'status' => 'aktif', 'tanggal' => '2030-01-01', 'jam_mulai' => '01:00'], $g);
    $ge = (int) ($res['data']['id'] ?? 0);
    if ($ge > 0) {
        $created['exams'][] = $ge;
    }
    $row = $pdo->query("SELECT status, tanggal, jam_mulai FROM exams WHERE id = $ge")->fetch() ?: [];
    check('Ujian baru dari guru selalu draft tanpa jadwal pilihan guru', $st === 200 && ($row['status'] ?? '') === 'draft' && ($row['tanggal'] ?? '') !== '2030-01-01', "status $st");
    [$st] = http('PUT', "$base/exams/manage.php", ['id' => $guruExam, 'subject_id' => $subjectId, 'class_ids' => [$classA], 'status' => 'aktif'], $g);
    check('Guru tidak bisa mengaktifkan ujian', $st === 403, "status $st");
    [$st] = http('PUT', "$base/exams/manage.php", ['id' => $guruExam, 'subject_id' => $subjectId, 'class_ids' => [$classA], 'tanggal' => '2030-01-01'], $ad);
    check('Admin tidak bisa mengubah jadwal ujian', $st === 403, "status $st");
    [$st] = http('PUT', "$base/exams/manage.php", ['id' => $guruExam, 'subject_id' => $subjectId, 'class_ids' => [$classA], 'status' => 'aktif', 'tanggal' => date('Y-m-d'), 'jam_mulai' => '07:00', 'jam_selesai' => '08:00'], $a);
    $row = $pdo->query("SELECT status, jam_mulai FROM exams WHERE id = $guruExam")->fetch() ?: [];
    [$st] = http('PUT', "$base/exams/manage.php", ['id' => $guruExam, 'status' => 'selesai', 'tanggal' => date('Y-m-d'), 'jam_mulai' => '07:00', 'jam_selesai' => '09:00'], $a);
    $row2 = $pdo->query("SELECT e.status, e.subject_id, (SELECT COUNT(*) FROM exam_classes ec WHERE ec.exam_id = e.id) AS kelas FROM exams e WHERE e.id = $guruExam")->fetch() ?: [];
    check('Aktivasi (hanya jadwal & status) tidak mengubah mapel/kelas', $st === 200 && $row2['status'] === 'selesai' && (int) $row2['subject_id'] === $subjectId && (int) $row2['kelas'] === 1, "status $st");
    check('Super Admin bisa menjadwalkan & mengaktifkan ujian', $st === 200 && $row['status'] === 'aktif' && str_starts_with((string) $row['jam_mulai'], '07:00'), "status $st");

    echo PHP_EOL . "Ubah poin soal setelah ujian dikerjakan" . PHP_EOL;
    $exPoin = $mkExam('Ujian ubah poin', 'aktif', $classA, '-30 minutes', '+90 minutes');
    $mkQ = function (string $tipe, float $poin, int $urutan, ?string $kunci = null) use ($pdo, $exPoin): int {
        $pdo->prepare('INSERT INTO questions (exam_id, tipe, pertanyaan, kunci_text, poin, urutan) VALUES (?, ?, ?, ?, ?, ?)')->execute([$exPoin, $tipe, "Soal $urutan", $kunci, $poin, $urutan]);
        return (int) $pdo->lastInsertId();
    };
    $pBenar = $mkQ('pg', 10, 1);
    $pSalah = $mkQ('pg', 10, 2);
    $pEsai = $mkQ('esai', 10, 3);
    $pNol = $mkQ('isian', 0, 4, 'kabah');
    $pdo->prepare("INSERT INTO question_options (question_id, teks_opsi, is_correct, urutan) VALUES (?, 'A', 1, 1)")->execute([$pBenar]);
    $optBenar = (int) $pdo->lastInsertId();
    $pdo->prepare("INSERT INTO question_options (question_id, teks_opsi, is_correct, urutan) VALUES (?, 'A', 1, 1)")->execute([$pSalah]);
    $pdo->prepare("INSERT INTO question_options (question_id, teks_opsi, is_correct, urutan) VALUES (?, 'B', 0, 2)")->execute([$pSalah]);
    $optSalah = (int) $pdo->lastInsertId();
    $poinUser2 = $mkUser('poin2', 'santri');
    $pdo->prepare('INSERT INTO students (user_id, class_id, nis) VALUES (?, ?, ?)')->execute([$poinUser2, $classA, "{$tag}_poin2"]);
    $poinStudent2 = (int) $pdo->lastInsertId();
    $mkSess = function (int $sid) use ($pdo, $exPoin, $pBenar, $pSalah, $pEsai, $pNol, $optBenar, $optSalah): int {
        $pdo->prepare("INSERT INTO exam_sessions (exam_id, student_id, started_at, status) VALUES (?, ?, NOW(), 'in_progress')")->execute([$exPoin, $sid]);
        $id = (int) $pdo->lastInsertId();
        saveAnswer($pdo, $id, $exPoin, $pBenar, [$optBenar], null);
        saveAnswer($pdo, $id, $exPoin, $pSalah, [$optSalah], null);
        saveAnswer($pdo, $id, $exPoin, $pEsai, null, 'Jawaban esai');
        saveAnswer($pdo, $id, $exPoin, $pNol, null, 'Kabah');
        return $id;
    };
    $sesKirim = $mkSess($studentId);
    gradeSession($pdo, $sesKirim);
    $sesJalan = $mkSess($poinStudent2);
    http('POST', "$base/sessions/grading.php", ['exam_id' => $exPoin, 'question_id' => $pEsai, 'grades' => [['session_id' => $sesKirim, 'poin' => 8]]], $a);
    $poinOf = fn(int $ses, int $q) => (float) $pdo->query("SELECT poin_diperoleh FROM exam_answers WHERE session_id = $ses AND question_id = $q")->fetchColumn();
    $hasilOf = fn(int $ses) => $pdo->query("SELECT nilai, max_poin, jumlah_benar, jumlah_salah FROM exam_results WHERE session_id = $ses")->fetch() ?: [];
    $isiJawaban = fn() => json_encode($pdo->query("SELECT a.id, a.question_id, a.selected_option_ids, a.answer_text, a.graded_by FROM exam_answers a JOIN exam_sessions x ON x.id = a.session_id WHERE x.exam_id = $exPoin ORDER BY a.id")->fetchAll());
    check('Data awal: nilai 18 dari 30', (float) ($hasilOf($sesKirim)['nilai'] ?? 0) === 18.0 && (float) $hasilOf($sesKirim)['max_poin'] === 30.0, json_encode($hasilOf($sesKirim)));
    $jawabanAwal = $isiJawaban();
    $ubah = ['exam_id' => $exPoin, 'poin' => [['question_id' => $pBenar, 'poin' => 20], ['question_id' => $pSalah, 'poin' => 5], ['question_id' => $pEsai, 'poin' => 20], ['question_id' => $pNol, 'poin' => 4]]];
    [$st] = http('PUT', "$base/exams/questions.php", $ubah, $s);
    check('Santri tidak bisa mengubah poin soal', $st === 403, "status $st");
    [$st] = http('PUT', "$base/exams/questions.php", $ubah, $g);
    check('Guru tidak bisa mengubah poin ujian milik orang lain', $st === 403, "status $st");
    [$st, $res] = http('PUT', "$base/exams/questions.php", $ubah, $a);
    check('Ubah poin berhasil walau sudah ada peserta', $st === 200 && ($res['data']['soal_diubah'] ?? 0) === 4 && ($res['data']['santri_dihitung_ulang'] ?? 0) === 1, "status $st, " . json_encode($res));
    check('Pilgan benar mendapat poin baru, yang salah tetap 0', $poinOf($sesKirim, $pBenar) === 20.0 && $poinOf($sesKirim, $pSalah) === 0.0);
    check('Essai yang sudah dikoreksi menyesuaikan (8/10 -> 16/20)', $poinOf($sesKirim, $pEsai) === 16.0, (string) $poinOf($sesKirim, $pEsai));
    check('Soal yang tadinya 0 poin: jawaban benar mendapat poin', $poinOf($sesKirim, $pNol) === 4.0, (string) $poinOf($sesKirim, $pNol));
    $h = $hasilOf($sesKirim);
    check('Nilai hasil ujian ikut dihitung ulang (40 dari 49)', (float) ($h['nilai'] ?? 0) === 40.0 && (float) $h['max_poin'] === 49.0, json_encode($h));
    check('Jawaban santri & tanda koreksi tidak berubah', $isiJawaban() === $jawabanAwal);
    $stJalan = $pdo->query("SELECT status FROM exam_sessions WHERE id = $sesJalan")->fetchColumn();
    check('Santri yang masih mengerjakan tidak terganggu', $stJalan === 'in_progress' && $hasilOf($sesJalan) === []);
    $gj = gradeSession($pdo, $sesJalan);
    check('Santri yang mengumpulkan kemudian memakai poin baru', (float) $gj['nilai'] === 24.0 && (float) $gj['max_poin'] === 49.0, json_encode($gj));
    [$st] = http('PUT', "$base/exams/questions.php", ['exam_id' => $exPoin, 'poin' => [['question_id' => $pBenar, 'poin' => 15], ['question_id' => $pEsai, 'poin' => 0]]], $a);
    check('Poin 0 ditolak & tidak ada yang berubah sebagian', $st === 422 && $poinOf($sesKirim, $pBenar) === 20.0 && $poinOf($sesKirim, $pEsai) === 16.0, "status $st");
    [$st] = http('PUT', "$base/exams/questions.php", ['exam_id' => $exPoin, 'poin' => [['question_id' => $qid, 'poin' => 50]]], $a);
    check('Soal dari ujian lain ditolak', $st === 422, "status $st");

    echo PHP_EOL . "Wajib ganti password" . PHP_EOL;
    $weakUser = $mkUser('lemah', 'guru');
    $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([password_hash('123', PASSWORD_BCRYPT), $weakUser]);
    $w = [];
    [$st, $res] = http('POST', "$base/auth/login.php", ['identifier' => "{$tag}_lemah", 'password' => '123'], $w);
    check('Login staf dengan password lemah ditandai wajib ganti', $st === 200 && ($res['data']['user']['must_change_password'] ?? false) === true, "status $st");
    [$st, $res] = http('GET', "$base/exams/manage.php", null, $w);
    check('Endpoint lain diblokir sebelum ganti password', $st === 403 && ($res['data']['must_change_password'] ?? false) === true, "status $st");
    [$st] = http('GET', "$base/auth/me.php", null, $w);
    check('Profil (me) tetap bisa dibuka', $st === 200, "status $st");
    [$st] = http('POST', "$base/auth/change_password.php", ['old_password' => '123', 'new_password' => '123'], $w);
    check('Password baru yang sama ditolak', $st === 400, "status $st");
    [$st] = http('POST', "$base/auth/change_password.php", ['old_password' => '123', 'new_password' => 'BaruSekali9'], $w);
    [$st2] = http('GET', "$base/exams/manage.php", null, $w);
    check('Setelah ganti password, akses kembali normal', $st === 200 && $st2 === 200, "status $st / $st2");

    echo PHP_EOL . "Lupa password" . PHP_EOL;
    $f = [];
    [$st, $res] = http('POST', "$base/auth/forgot_password.php", ['identifier' => "{$tag}_santri"], $f);
    [$st2, $res2] = http('POST', "$base/auth/forgot_password.php", ['identifier' => "{$tag}_tidakada"], $f);
    check('Permintaan reset diterima (pesan sama untuk akun tak terdaftar)', $st === 200 && $st2 === 200 && $res['message'] === $res2['message'], "status $st / $st2");
    [, $res] = http('GET', "$base/users/manage.php", null, $a);
    $row = current(array_filter($res['data'] ?? [], fn($r) => (int) $r['id'] === $santriUser)) ?: [];
    check('Admin melihat permintaan reset', !empty($row['reset_requested_at']));
    [$st] = http('PUT', "$base/users/manage.php", ['id' => $santriUser, 'password' => 'Sementara1'], $a);
    $after = $pdo->query("SELECT u.must_change_password, (SELECT COUNT(*) FROM password_reset_requests WHERE user_id = u.id AND status = 'pending') AS pending FROM users u WHERE u.id = $santriUser")->fetch();
    check('Reset oleh admin: santri tidak dipaksa ganti & permintaan selesai', $st === 200 && (int) $after['must_change_password'] === 0 && (int) $after['pending'] === 0, "status $st");
    $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([password_hash('123', PASSWORD_BCRYPT), $santriUser]);
    $s123 = [];
    [$st, $res] = http('POST', "$base/auth/login.php", ['identifier' => "{$tag}_santri", 'password' => '123'], $s123);
    [$st2] = http('GET', "$base/exams/manage.php", null, $s123);
    check('Santri bisa login dengan 123 tanpa dipaksa ganti password', $st === 200 && ($res['data']['user']['must_change_password'] ?? true) === false && $st2 === 200, "status $st / $st2");
    $pdo->prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?')->execute([$hash, $santriUser]);

    echo PHP_EOL . "Import santri" . PHP_EOL;
    $importRows = [
        ['nama_lengkap' => "Impor Satu $tag", 'nis' => "{$tag}_i1", 'kelas' => "$tag-A"],
        ['nama_lengkap' => "Impor Dua $tag", 'nis' => "{$tag}_i2", 'email' => "{$tag}_i2@test.local", 'kelas' => "Kelas $tag-B"],
        ['nama_lengkap' => '', 'nis' => "{$tag}_i3"],
        ['nama_lengkap' => 'Kelas Salah', 'nis' => "{$tag}_i4", 'kelas' => 'Tidak Ada'],
        ['nama_lengkap' => 'NIS Ganda', 'nis' => "{$tag}_nis2"],
    ];
    [$st] = http('POST', "$base/users/import.php", ['rows' => $importRows, 'dry_run' => true], $g);
    check('Guru tidak bisa impor santri', $st === 403, "status $st");
    [$st, $res] = http('POST', "$base/users/import.php", ['rows' => $importRows, 'dry_run' => true], $ad);
    $cnt = (int) $pdo->query("SELECT COUNT(*) FROM students s JOIN users u ON u.id = s.user_id WHERE u.nama_lengkap LIKE 'Impor % {$tag}'")->fetchColumn();
    check('Cek dulu (dry run): 2 valid, 3 error, belum tersimpan', $st === 200 && ($res['data']['summary']['valid'] ?? 0) === 2 && ($res['data']['summary']['error'] ?? 0) === 3 && $cnt === 0, "status $st");
    [$st, $res] = http('POST', "$base/users/import.php", ['rows' => $importRows], $ad);
    $imported = $pdo->query("SELECT u.id, u.must_change_password, s.class_id FROM students s JOIN users u ON u.id = s.user_id WHERE u.nama_lengkap LIKE 'Impor % {$tag}' ORDER BY s.nis")->fetchAll();
    foreach ($imported as $imp) {
        $created['users'][] = (int) $imp['id'];
    }
    $pw123 = $imported ? password_verify('123', (string) $pdo->query('SELECT password_hash FROM users WHERE id = ' . (int) $imported[0]['id'])->fetchColumn()) : false;
    check('Impor menyimpan 2 santri dengan kelas, password 123, tanpa paksa ganti', $st === 200 && count($imported) === 2 && (int) $imported[0]['class_id'] === $classA && (int) $imported[1]['class_id'] === $classB && (int) $imported[0]['must_change_password'] === 0 && $pw123, "status $st, jumlah " . count($imported));
    [$st] = http('POST', "$base/users/import.php", ['rows' => $importRows, 'dry_run' => true], $s);
    check('Santri tidak bisa impor', $st === 403, "status $st");

    echo PHP_EOL . "Log aktivitas" . PHP_EOL;
    [$st, $res] = http('GET', "$base/audit/list.php?q=" . urlencode($tag), null, $a);
    $actions = array_column($res['data']['rows'] ?? [], 'action');
    check('Aktivitas tercatat (impor, reset, master)', $st === 200 && in_array('user_import', $actions, true) && in_array('password_reset', $actions, true) && in_array('master_change', $actions, true), 'aksi: ' . implode(',', array_unique($actions)));
    [$st] = http('GET', "$base/audit/list.php", null, $g);
    check('Guru tidak bisa melihat log aktivitas', $st === 403, "status $st");

    echo PHP_EOL . "Lainnya" . PHP_EOL;
    [$st] = http('POST', "$base/auth/offline.php", null, $s);
    check('Endpoint offline tersedia', $st === 200, "status $st");

    echo PHP_EOL . "Login" . PHP_EOL;
    $x = [];
    $last = 0;
    for ($i = 0; $i < 6; $i++) {
        [$last] = http('POST', "$base/auth/login.php", ['identifier' => "{$tag}_nobody", 'password' => 'salah'], $x);
    }
    check('Login salah berulang diblokir sementara', $last === 429, "status $last");
} catch (Throwable $e) {
    $failed++;
    echo '  [ERROR] ' . $e->getMessage() . PHP_EOL;
} finally {
    // ---------- Bersihkan data uji ----------
    $in = fn(array $ids) => $ids ? implode(',', array_map('intval', $ids)) : '0';
    $e = $in($created['exams']);
    $u = $in($created['users']);
    $pdo->exec("DELETE a FROM exam_answers a JOIN exam_sessions s ON s.id = a.session_id WHERE s.exam_id IN ($e)");
    $pdo->exec("DELETE FROM exam_results WHERE exam_id IN ($e)");
    $pdo->exec("DELETE FROM exam_violations WHERE exam_id IN ($e)");
    $pdo->exec("DELETE FROM exam_sessions WHERE exam_id IN ($e)");
    $pdo->exec("DELETE o FROM question_options o JOIN questions q ON q.id = o.question_id WHERE q.exam_id IN ($e)");
    $pdo->exec("DELETE FROM questions WHERE exam_id IN ($e)");
    $pdo->exec("DELETE FROM exam_classes WHERE exam_id IN ($e)");
    $pdo->exec("DELETE FROM exams WHERE id IN ($e)");
    $pdo->exec("DELETE FROM students WHERE user_id IN ($u)");
    $pdo->exec("DELETE ts FROM teacher_subjects ts JOIN teachers t ON t.id = ts.teacher_id WHERE t.user_id IN ($u)");
    $pdo->exec("DELETE FROM teachers WHERE user_id IN ($u)");
    $pdo->exec("DELETE FROM user_roles WHERE user_id IN ($u)");
    $pdo->exec("DELETE FROM password_reset_requests WHERE user_id IN ($u)");
    $pdo->exec("DELETE FROM audit_logs WHERE user_id IN ($u) OR target_id IN ($u) AND target_type = 'user'");
    $pdo->exec("DELETE FROM users WHERE id IN ($u)");
    $pdo->exec('DELETE FROM classes WHERE id IN (' . $in($created['classes']) . ')');
    $pdo->exec('DELETE FROM subjects WHERE id IN (' . $in($created['subjects']) . ')');
    proc_terminate($server);
}

echo PHP_EOL . "Hasil: $passed lulus, $failed gagal" . PHP_EOL;
exit($failed > 0 ? 1 : 0);

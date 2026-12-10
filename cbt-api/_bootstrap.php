<?php

declare(strict_types=1);

if (!function_exists('env')) {
    /**
     * Urutan: environment variable -> cbt-api/config.php (tidak di-commit) -> default.
     */
    function env(string $key, mixed $default = null): mixed
    {
        static $config = null;
        if ($config === null) {
            $file = __DIR__ . '/config.php';
            $loaded = is_file($file) ? require $file : [];
            $config = is_array($loaded) ? $loaded : [];
        }

        $value = getenv($key);
        if ($value !== false) {
            return $value;
        }
        return array_key_exists($key, $config) ? $config[$key] : $default;
    }
}

date_default_timezone_set((string) env('APP_TIMEZONE', 'Asia/Jakarta'));

header('Content-Type: application/json; charset=utf-8');

// $allowedOrigins = array_filter(array_map('trim', explode(',', getenv('CORS_ALLOWED_ORIGINS') ?: 'http://localhost:5173,http://127.0.0.1:5173')));
$allowedOrigins = array_filter(array_map(
    'trim',
    explode(',', env('CORS_ALLOWED_ORIGINS', '')
        ?: 'https://cbt-v2.abudzarproject.com,http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174')
));

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && (in_array($origin, $allowedOrigins, true) || in_array('*', $allowedOrigins, true))) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Access-Control-Allow-Credentials: true');
    header('Vary: Origin');
}
header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if (session_status() !== PHP_SESSION_ACTIVE) {
    $secure = (($_SERVER['HTTPS'] ?? '') !== '' && ($_SERVER['HTTPS'] ?? '') !== 'off');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'domain' => '',
        'secure' => $secure,
        'httponly' => true,
        'samesite' => $secure ? 'None' : 'Lax',
    ]);
    session_name('cbt_session');
    // Simpan sesi di folder milik aplikasi, bukan folder sesi bersama milik hosting
    // (/opt/alt/php*/var/lib/php/session) yang dibersihkan otomatis tiap 24 menit dan dipakai
    // banyak situs: di sana sesi santri hilang di tengah ujian → "Unauthorized".
    $sessDir = cbtSessionDir();
    if ($sessDir !== null) {
        $oldDir = session_save_path();
        session_save_path($sessDir);
        ini_set('session.gc_maxlifetime', '43200'); // 12 jam
        ini_set('session.gc_probability', '1');
        ini_set('session.gc_divisor', '1000');
        // Pindahkan sesi yang masih ada di folder lama agar santri yang sedang login tidak keluar
        $sid = (string) ($_COOKIE['cbt_session'] ?? '');
        if ($sid !== '' && preg_match('/^[A-Za-z0-9,-]{20,128}$/', $sid) && $oldDir !== '' && $oldDir !== $sessDir) {
            $oldPath = preg_replace('/^.*;/', '', $oldDir);
            $from = rtrim($oldPath, '/') . '/sess_' . $sid;
            $to = $sessDir . DIRECTORY_SEPARATOR . 'sess_' . $sid;
            if (!is_file($to) && @is_readable($from)) {
                @copy($from, $to);
            }
        }
    }
    $sessionStarted = @session_start();
    // Cookie sesi dikirim tetapi isinya kosong = sesi hilang (file sesi terhapus / gagal dibaca).
    // Dicatat agar penyebab "Unauthorized" di tengah ujian bisa ditelusuri.
    if (!$sessionStarted || (isset($_COOKIE['cbt_session']) && empty($_SESSION['uid'])
            && !str_contains((string) ($_SERVER['REQUEST_URI'] ?? ''), '/auth/login.php'))) {
        logDbError(0, $sessionStarted ? -1 : -2, $sessionStarted
            ? 'SESSION_EMPTY save_path=' . session_save_path() . ' gc=' . ini_get('session.gc_maxlifetime')
            : 'SESSION_START_FAILED ' . (error_get_last()['message'] ?? ''));
    }
}

/** Folder sesi milik aplikasi (di luar web root bila bisa), atau null bila tidak ada yang bisa ditulis. */
function cbtSessionDir(): ?string
{
    $candidates = [];
    $custom = (string) env('SESSION_DIR', '');
    if ($custom !== '') {
        $candidates[] = $custom;
    }
    if (DIRECTORY_SEPARATOR === '/') {
        $home = (string) (getenv('HOME') ?: '');
        if ($home === '' && function_exists('posix_getpwuid') && function_exists('posix_geteuid')) {
            $home = (string) (posix_getpwuid(posix_geteuid())['dir'] ?? '');
        }
        if ($home !== '') {
            $candidates[] = rtrim($home, '/') . '/cbt_sessions';
        }
    }
    $candidates[] = __DIR__ . DIRECTORY_SEPARATOR . '_sessions';

    foreach ($candidates as $dir) {
        if ((is_dir($dir) || @mkdir($dir, 0700, true)) && is_writable($dir)) {
            if (str_starts_with($dir, __DIR__) && !is_file($dir . '/.htaccess')) {
                @file_put_contents($dir . '/.htaccess', "Require all denied" . PHP_EOL . "Deny from all" . PHP_EOL);
            }
            return $dir;
        }
    }
    return null;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $socket = env('DB_SOCKET', '');
    $socket = $socket === '' ? null : $socket;
    $host = env('DB_HOST', '127.0.0.1');
    $port = (int) (env('DB_PORT', '3306') ?: 3306);
    $name = env('DB_NAME', 'cbt');
    $user = env('DB_USER', 'root');
    $pass = env('DB_PASS', env('DB_PASSWORD', ''));


    if ($socket) {
        $dsn = 'mysql:unix_socket=' . $socket . ';dbname=' . $name . ';charset=utf8mb4';
    } else {
        $dsn = 'mysql:host=' . $host . ';port=' . $port . ';dbname=' . $name . ';charset=utf8mb4';
    }

    try {
        // Shared hosting membatasi jumlah koneksi MySQL per user (max_user_connections).
        // Saat banyak santri submit bersamaan, koneksi bisa ditolak sesaat: coba ulang dengan jeda singkat.
        $attempt = 0;
        while (true) {
            try {
                $pdo = new PDO($dsn, $user, $pass, [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    PDO::ATTR_EMULATE_PREPARES => false,
                ]);
                break;
            } catch (PDOException $e) {
                $code = (int) ($e->errorInfo[1] ?? 0);
                $msg = $e->getMessage();
                $transient = in_array($code, [1040, 1203, 1226, 2002, 2003, 2006, 2013], true)
                    || (bool) preg_match('/\[(1040|1203|1226|2002|2003|2006|2013)\]/', $msg);
                logDbError($attempt + 1, $code, $msg);
                if (!$transient || ++$attempt >= 5) {
                    throw $e;
                }
                usleep(random_int(200000, 600000) * $attempt);
            }
        }
        // Samakan zona waktu MySQL dengan PHP agar NOW() dan time() konsisten
        $pdo->exec("SET time_zone = '" . date('P') . "'");
        ensureSchema($pdo, $name);
    } catch (PDOException $e) {
        // 503 + db_retry: belum ada perubahan data, jadi frontend aman mengulang request ini
        http_response_code(503);
        header('Retry-After: 2');
        error_log('CBT DB connect error: ' . $e->getMessage());
        echo json_encode([
            'success' => false,
            'message' => env('APP_DEBUG', '') === '1' ? 'Koneksi database gagal: ' . $e->getMessage() : 'Koneksi database gagal.',
            'data' => ['db_retry' => true],
        ]);
        exit;
    }

    return $pdo;
}

/**
 * Catat kegagalan koneksi MySQL ke cbt-api/_db-errors.log.php (bisa dibaca lewat FTP).
 * Berawalan "<?php exit;" sehingga tidak pernah tampil bila dibuka dari browser.
 */
function logDbError(int $attempt, int $code, string $msg): void
{
    $file = __DIR__ . '/_db-errors.log.php';
    if (is_file($file) && filesize($file) > 300000) {
        @unlink($file);
    }
    $line = sprintf(
        "%s attempt=%d code=%d uri=%s msg=%s\n",
        date('Y-m-d H:i:s'),
        $attempt,
        $code,
        substr((string) ($_SERVER['REQUEST_URI'] ?? '-'), 0, 120),
        substr(preg_replace('/\s+/', ' ', $msg), 0, 200)
    );
    if (!is_file($file)) {
        $line = "<?php exit; ?>\n" . $line;
    }
    @file_put_contents($file, $line, FILE_APPEND | LOCK_EX);
}

function respond(bool $success, string $message, mixed $data = null, int $status = 200): never
{
    http_response_code($status);
    $payload = ['success' => $success, 'message' => $message];
    if ($data !== null) {
        $payload['data'] = $data;
    }
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function ok(mixed $data = null, string $message = 'OK'): never
{
    respond(true, $message, $data);
}

function fail(string $message, int $status = 400, mixed $data = null): never
{
    respond(false, $message, $data, $status);
}

function body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') {
        return [];
    }
    $json = json_decode($raw, true);
    if (is_array($json)) {
        return $json;
    }
    return [];
}

function input(string $key, mixed $default = null): mixed
{
    $b = body();
    if (array_key_exists($key, $b)) {
        return $b[$key];
    }
    if (array_key_exists($key, $_POST)) {
        return $_POST[$key];
    }
    if (array_key_exists($key, $_GET)) {
        return $_GET[$key];
    }
    return $default;
}

function method(string $expected): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== $expected) {
        fail('Method not allowed', 405);
    }
}

function currentUserId(): ?int
{
    return isset($_SESSION['uid']) ? (int) $_SESSION['uid'] : null;
}

function currentUser(): ?array
{
    $uid = currentUserId();
    if ($uid === null) {
        return null;
    }
    $stmt = db()->prepare('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1');
    $stmt->execute([$uid]);
    $user = $stmt->fetch();
    if (!$user) {
        return null;
    }
    // Satu orang bisa punya beberapa role. 'role' = role yang sedang aktif di sesi ini,
    // 'primary_role' = role utama (default saat login), 'roles' = semua role miliknya.
    $roles = userRoles((int) $user['id'], (string) $user['role']);
    $active = (string) ($_SESSION['active_role'] ?? '');
    $user['primary_role'] = $user['role'];
    $user['roles'] = $roles;
    $user['role'] = in_array($active, $roles, true) ? $active : (in_array($user['role'], $roles, true) ? $user['role'] : $roles[0]);
    return $user;
}

const ROLES = ['super_admin', 'admin', 'guru', 'santri'];
/** Password awal santri baru (tambah manual / import). Santri bisa menggantinya sendiri. */
const DEFAULT_SANTRI_PASSWORD = '123';
const ROLE_LABELS = ['super_admin' => 'Super Admin', 'admin' => 'Admin', 'guru' => 'Guru', 'santri' => 'Santri'];

/** Semua role milik user, urut dari hak akses tertinggi. */
function userRoles(int $userId, ?string $fallback = null): array
{
    $stmt = db()->prepare('SELECT role FROM user_roles WHERE user_id = ?');
    $stmt->execute([$userId]);
    $roles = array_column($stmt->fetchAll(), 'role');
    if ($fallback !== null && !in_array($fallback, $roles, true)) {
        $roles[] = $fallback;
    }
    $roles = array_values(array_filter(ROLES, fn($r) => in_array($r, $roles, true)));
    return $roles ?: ['santri'];
}

/**
 * Simpan daftar role user + role utama, dan pastikan data pendukungnya ada
 * (baris students untuk santri, baris teachers untuk guru). Data lama tidak dihapus
 * saat role dicabut agar riwayat ujian/nilai tetap utuh.
 */
function syncUserRoles(int $userId, array $roles, ?string $primary = null): array
{
    $roles = array_values(array_filter(ROLES, fn($r) => in_array($r, $roles, true)));
    if (empty($roles)) {
        fail('Minimal satu role harus dipilih.');
    }
    if ($primary === null || !in_array($primary, $roles, true)) {
        $primary = $roles[0];
    }
    $pdo = db();
    $pdo->prepare('DELETE FROM user_roles WHERE user_id = ?')->execute([$userId]);
    $ins = $pdo->prepare('INSERT INTO user_roles (user_id, role) VALUES (?, ?)');
    foreach ($roles as $r) {
        $ins->execute([$userId, $r]);
    }
    $pdo->prepare('UPDATE users SET role = ?, updated_at = NOW() WHERE id = ?')->execute([$primary, $userId]);

    if (in_array('santri', $roles, true)) {
        $chk = $pdo->prepare('SELECT id FROM students WHERE user_id = ? LIMIT 1');
        $chk->execute([$userId]);
        if (!$chk->fetch()) {
            $un = $pdo->prepare('SELECT username FROM users WHERE id = ? LIMIT 1');
            $un->execute([$userId]);
            $username = (string) $un->fetchColumn();
            $pdo->prepare('INSERT INTO students (user_id, class_id, nis, nisn) VALUES (?, NULL, ?, NULL)')
                ->execute([$userId, $username !== '' ? $username : 'santri' . $userId]);
        }
    }
    if (in_array('guru', $roles, true)) {
        $chk = $pdo->prepare('SELECT id FROM teachers WHERE user_id = ? LIMIT 1');
        $chk->execute([$userId]);
        if (!$chk->fetch()) {
            $pdo->prepare('INSERT INTO teachers (user_id) VALUES (?)')->execute([$userId]);
        }
    }
    return $roles;
}

/** Ambil & validasi daftar role dari input (mendukung format lama: satu 'role'). */
function rolesFromInput(?string $defaultRole = null): ?array
{
    $raw = input('roles');
    if ($raw === null) {
        $single = input('role', $defaultRole);
        if ($single === null) {
            return null;
        }
        $raw = [$single];
    }
    if (!is_array($raw)) {
        fail('roles harus berupa daftar.');
    }
    $roles = array_values(array_unique(array_map('strval', $raw)));
    foreach ($roles as $r) {
        if (!in_array($r, ROLES, true)) {
            fail('Role tidak valid: ' . $r);
        }
    }
    if (empty($roles)) {
        fail('Minimal satu role harus dipilih.');
    }
    return $roles;
}

function requireAuth(): array
{
    $user = currentUser();
    if (!$user) {
        fail('Unauthorized', 401);
    }
    if ($user['status'] === 'suspended') {
        fail('Akun Anda sedang disuspend.', 403, ['suspended' => true]);
    }
    // Akun yang wajib ganti password hanya boleh memakai endpoint akun (me, ganti password, logout)
    if ((int) ($user['must_change_password'] ?? 0) === 1 && !defined('ALLOW_PENDING_PASSWORD_CHANGE')) {
        fail('Anda wajib mengganti password terlebih dahulu.', 403, ['must_change_password' => true]);
    }
    return $user;
}

/** Staf: Super Admin, Admin, atau Guru (role aktif). */
function requireAdmin(): array
{
    $user = requireAuth();
    if (!isStaff($user)) {
        fail('Forbidden', 403);
    }
    return $user;
}
/** Pengelola: Super Admin atau Admin (role aktif). */
function requireManager(): array
{
    $user = requireAuth();
    if (!isManager($user)) {
        fail('Hanya Super Admin atau Admin yang dapat melakukan aksi ini.', 403);
    }
    return $user;
}

function publicUser(array $user): array
{
    return [
        'id' => (int) $user['id'],
        'username' => $user['username'],
        'email' => $user['email'],
        'role' => $user['role'],
        'roles' => $user['roles'] ?? [$user['role']],
        'primary_role' => $user['primary_role'] ?? $user['role'],
        'status' => $user['status'],
        'nama_lengkap' => $user['nama_lengkap'],
        'nama_panggilan' => $user['nama_panggilan'],
        'avatar' => $user['avatar'],
        'last_login_at' => $user['last_login_at'] ?? null,
        'must_change_password' => (int) ($user['must_change_password'] ?? 0) === 1,
        'created_at' => $user['created_at'] ?? null,
    ];
}

function profileFor(array $user): array
{
    $profile = [
        'nis' => null,
        'nisn' => null,
        'nip' => null,
        'kelas' => null,
        'class_id' => null,
        'student_id' => null,
        'teacher_id' => null,
        'total_violations' => 0,
    ];

    if (in_array('santri', $user['roles'] ?? [$user['role']], true)) {
        $stmt = db()->prepare('SELECT s.*, c.name AS kelas_name FROM students s LEFT JOIN classes c ON c.id = s.class_id WHERE s.user_id = ? LIMIT 1');
        $stmt->execute([(int) $user['id']]);
        $s = $stmt->fetch();
        if ($s) {
            $profile['nis'] = $s['nis'];
            $profile['nisn'] = $s['nisn'];
            $profile['kelas'] = $s['kelas_name'];
            $profile['class_id'] = $s['class_id'] !== null ? (int) $s['class_id'] : null;
            $profile['student_id'] = (int) $s['id'];

            $v = db()->prepare('SELECT COUNT(*) FROM exam_violations WHERE student_id = ?');
            $v->execute([(int) $s['id']]);
            $profile['total_violations'] = (int) $v->fetchColumn();
        }
    }
    if (in_array('guru', $user['roles'] ?? [$user['role']], true)) {
        $stmt = db()->prepare('SELECT * FROM teachers WHERE user_id = ? LIMIT 1');
        $stmt->execute([(int) $user['id']]);
        $t = $stmt->fetch();
        if ($t) {
            $profile['nip'] = $t['nip'];
            $profile['teacher_id'] = (int) $t['id'];
        }
    }

    return $profile;
}

function studentIdForUser(int $userId): ?int
{
    $stmt = db()->prepare('SELECT id FROM students WHERE user_id = ? LIMIT 1');
    $stmt->execute([$userId]);
    $id = $stmt->fetchColumn();
    return $id === false ? null : (int) $id;
}

function activeSemesterId(): int
{
    $id = db()->query('SELECT id FROM semesters WHERE is_active = 1 ORDER BY id LIMIT 1')->fetchColumn();
    if ($id !== false) {
        return (int) $id;
    }
    $id = db()->query('SELECT id FROM semesters ORDER BY id LIMIT 1')->fetchColumn();
    return $id === false ? 1 : (int) $id;
}

function apiBaseUrl(): string
{
    $proto = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $docRoot = rtrim(str_replace('\\', '/', $_SERVER['DOCUMENT_ROOT'] ?? ''), '/');
    $base = str_replace('\\', '/', __DIR__);
    if ($docRoot !== '' && strpos($base, $docRoot) === 0) {
        $base = substr($base, strlen($docRoot));
    }
    $base = rtrim($base, '/');
    return $proto . '://' . $host . $base;
}

function requireSuperAdmin(): array
{
    $user = requireAuth();
    if ($user['role'] !== 'super_admin') {
        fail('Forbidden', 403);
    }
    return $user;
}

function isStaff(array $user): bool
{
    return in_array($user['role'], ['guru', 'admin', 'super_admin'], true);
}
function isManager(array $user): bool
{
    return in_array($user['role'], ['admin', 'super_admin'], true);
}

/**
 * Syarat SQL ujian yang boleh diakses seorang guru: ujian miliknya (guru pengampu / created_by)
 * ATAU ujian dari mapel yang ia ampu (teacher_subjects, diatur di Data User).
 */
function guruExamScopeSql(int $userId, string $alias = 'e'): string
{
    return "($alias.created_by = $userId OR $alias.subject_id IN (
                SELECT ts.subject_id FROM teacher_subjects ts JOIN teachers t ON t.id = ts.teacher_id WHERE t.user_id = $userId))";
}

/**
 * Apakah user (role aktif) boleh mengubah ujian ini?
 * Super Admin & Admin: semua ujian. Guru: ujian miliknya atau dari mapel yang ia ampu.
 */
function canManageExam(array $user, int $examId): bool
{
    if (isManager($user)) {
        return true;
    }
    if ($user['role'] !== 'guru') {
        return false;
    }
    $stmt = db()->prepare('SELECT 1 FROM exams e WHERE e.id = ? AND e.deleted_at IS NULL AND ' . guruExamScopeSql((int) $user['id']) . ' LIMIT 1');
    $stmt->execute([$examId]);
    return $stmt->fetchColumn() !== false;
}
function requireExamAccess(array $user, int $examId): void
{
    if (!canManageExam($user, $examId)) {
        fail('Guru hanya dapat mengelola ujian miliknya sendiri.', 403);
    }
}

/**
 * Apakah $actor boleh mengubah akun $targetId?
 * Super Admin: semua. Admin: hanya akun yang rolenya guru/santri saja.
 */
function canManageUser(array $actor, int $targetId): bool
{
    if ($actor['role'] === 'super_admin') {
        return true;
    }
    if ($actor['role'] !== 'admin') {
        return false;
    }
    $roles = userRoles($targetId);
    return empty(array_intersect($roles, ['admin', 'super_admin']));
}
/** Role yang boleh diberikan oleh $actor. */
function assignableRoles(array $actor): array
{
    return match ($actor['role']) {
        'super_admin' => ROLES,
        'admin' => ['guru', 'santri'],
        default => [],
    };
}

/**
 * Rentang waktu ujian [mulai, selesai] sebagai timestamp, atau null jika jadwal tidak lengkap.
 */
function examWindow(array $exam): ?array
{
    $tanggal = (string) ($exam['tanggal'] ?? '');
    $mulai = (string) ($exam['jam_mulai'] ?? '');
    $selesai = (string) ($exam['jam_selesai'] ?? '');
    if ($tanggal === '' || $mulai === '' || $selesai === '') {
        return null;
    }
    $start = strtotime($tanggal . ' ' . $mulai);
    $end = strtotime($tanggal . ' ' . $selesai);
    if ($start === false || $end === false) {
        return null;
    }
    if ($end <= $start) {
        $end += 86400; // ujian melewati tengah malam
    }
    return [$start, $end];
}

function studentClassId(int $studentId): ?int
{
    $stmt = db()->prepare('SELECT class_id FROM students WHERE id = ? LIMIT 1');
    $stmt->execute([$studentId]);
    $cid = $stmt->fetchColumn();
    return ($cid === false || $cid === null) ? null : (int) $cid;
}

/**
 * Apakah ujian ditujukan untuk kelas santri ini. Ujian tanpa kelas = untuk semua kelas.
 */
function examIsForStudent(int $examId, int $studentId): bool
{
    $stmt = db()->prepare('SELECT class_id FROM exam_classes WHERE exam_id = ?');
    $stmt->execute([$examId]);
    $classIds = array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
    if (empty($classIds)) {
        return true;
    }
    $own = studentClassId($studentId);
    return $own !== null && in_array($own, $classIds, true);
}

/**
 * Pesan penolakan bila santri tidak boleh memulai ujian sekarang, atau null jika boleh.
 */
function examStartError(array $exam, int $studentId): ?string
{
    if (($exam['status'] ?? '') !== 'aktif') {
        return 'Ujian belum dibuka atau sudah ditutup.';
    }
    if (!examIsForStudent((int) $exam['id'], $studentId)) {
        return 'Ujian ini bukan untuk kelas Anda.';
    }
    $window = examWindow($exam);
    if ($window !== null) {
        [$start, $end] = $window;
        $now = time();
        if ($now < $start) {
            return 'Ujian belum dimulai. Jadwal: ' . date('d-m-Y H:i', $start) . '.';
        }
        if ($now > $end) {
            return 'Waktu pelaksanaan ujian sudah berakhir.';
        }
    }
    return null;
}

/**
 * Batas akhir pengerjaan sesi (timestamp): durasi sejak mulai, dibatasi jam selesai ujian,
 * ditambah waktu tambahan yang diberikan pengawas (extra_seconds).
 */
function sessionBaseDeadline(array $session, array $exam): int
{
    $started = strtotime((string) $session['started_at']) ?: time();
    $deadline = $started + ((int) $exam['durasi']) * 60;
    $window = examWindow($exam);
    if ($window !== null && $window[1] > $started) {
        $deadline = min($deadline, $window[1]);
    }
    return $deadline;
}

/**
 * Sesi yang dibuka lagi pengawas menyimpan jatah waktunya di resume_seconds; jatah itu baru
 * mulai berjalan saat santri kembali (membuka ujian / menyimpan jawaban). Mengubah $session.
 */
function activateResumeTime(array &$session, array $exam): void
{
    $resume = (int) ($session['resume_seconds'] ?? 0);
    if ($resume <= 0) {
        return;
    }
    if (array_key_exists('remaining_seconds', $session) && $session['remaining_seconds'] === null) {
        // Ujian susulan yang dibuka pengawas (lihat exams/monitor.php): santri baru masuk sekarang.
        // Waktu mulai dicatat sekarang (dimundurkan bila jatahnya lebih pendek dari durasi) agar
        // batas akhirnya tepat sekarang + jatah, baik jadwal ujian sudah lewat maupun belum.
        $now = time();
        $started = $now - max(0, ((int) $exam['durasi']) * 60 - $resume);
        $session['started_at'] = date('Y-m-d H:i:s', $started);
        $extra = max(0, $now + $resume - sessionBaseDeadline($session, $exam));
        db()->prepare('UPDATE exam_sessions SET started_at = ?, remaining_seconds = ?, extra_seconds = ?, resume_seconds = 0
                       WHERE id = ? AND resume_seconds > 0')
            ->execute([$session['started_at'], ((int) $exam['durasi']) * 60, $extra, (int) $session['id']]);
        $session['remaining_seconds'] = ((int) $exam['durasi']) * 60;
        $session['extra_seconds'] = $extra;
        $session['resume_seconds'] = 0;
        return;
    }
    $newDeadline = max(sessionDeadline($session, $exam), time()) + $resume;
    $extra = max(0, $newDeadline - sessionBaseDeadline($session, $exam));
    db()->prepare('UPDATE exam_sessions SET extra_seconds = ?, resume_seconds = 0 WHERE id = ? AND resume_seconds > 0')
        ->execute([$extra, (int) $session['id']]);
    $session['extra_seconds'] = $extra;
    $session['resume_seconds'] = 0;
}

function sessionDeadline(array $session, array $exam): int
{
    return sessionBaseDeadline($session, $exam) + (int) ($session['extra_seconds'] ?? 0);
}

// ---- Pembatasan percobaan login (berbasis file, tanpa tabel tambahan) ----

const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_LOCK_SECONDS = 300;

function loginThrottleFile(string $identifier): string
{
    $dir = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'cbt_login_throttle';
    if (!is_dir($dir)) {
        @mkdir($dir, 0700, true);
    }
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    return $dir . DIRECTORY_SEPARATOR . hash('sha256', strtolower($identifier) . '|' . $ip) . '.json';
}

function loginThrottleState(string $identifier): array
{
    $file = loginThrottleFile($identifier);
    $data = is_file($file) ? json_decode((string) @file_get_contents($file), true) : null;
    return is_array($data) ? $data + ['count' => 0, 'first' => 0] : ['count' => 0, 'first' => 0];
}

function loginThrottleCheck(string $identifier): void
{
    $state = loginThrottleState($identifier);
    $wait = ($state['first'] + LOGIN_LOCK_SECONDS) - time();
    if ($state['count'] >= LOGIN_MAX_ATTEMPTS && $wait > 0) {
        fail('Terlalu banyak percobaan login. Coba lagi dalam ' . (int) ceil($wait / 60) . ' menit.', 429);
    }
}

function loginThrottleFail(string $identifier): void
{
    $state = loginThrottleState($identifier);
    if (time() - (int) $state['first'] > LOGIN_LOCK_SECONDS) {
        $state = ['count' => 0, 'first' => time()];
    }
    $state['count']++;
    @file_put_contents(loginThrottleFile($identifier), json_encode($state), LOCK_EX);
}

function loginThrottleReset(string $identifier): void
{
    @unlink(loginThrottleFile($identifier));
}

// ---- Skema tambahan (dibuat otomatis, aman dijalankan berulang) ----

const SCHEMA_VERSION = 9;

/**
 * Apakah teks (nama mapel / judul ujian) menunjukkan mapel IT?
 * "IT" harus huruf besar & berdiri sendiri; kata lain tidak peka huruf besar/kecil.
 */
function looksLikeIt(?string $text): bool
{
    $text = (string) $text;
    return preg_match('/(?<![A-Za-z])(IT|I\.T\.?)(?![A-Za-z])/', $text) === 1
        || preg_match('/\b(tik|informatika|komputer|teknologi\s+informasi|pemrograman|coding|programming)\b/i', $text) === 1;
}

/** id mapel berkode IT (dibuat bila belum ada). */
function itSubjectId(PDO $pdo): int
{
    $id = (int) $pdo->query("SELECT id FROM subjects WHERE UPPER(TRIM(kode)) = 'IT' AND deleted_at IS NULL ORDER BY id LIMIT 1")->fetchColumn();
    if ($id > 0) {
        return $id;
    }
    // Mapel ber-nama IT tetapi kodenya kosong/lain → beri kode IT
    foreach ($pdo->query('SELECT id, kode, name FROM subjects WHERE deleted_at IS NULL ORDER BY id')->fetchAll() as $s) {
        if (looksLikeIt($s['name']) || looksLikeIt($s['kode'])) {
            $pdo->prepare("UPDATE subjects SET kode = 'IT' WHERE id = ?")->execute([$s['id']]);
            return (int) $s['id'];
        }
    }
    $pdo->exec("INSERT INTO subjects (kode, name) VALUES ('IT', 'IT')");
    return (int) $pdo->lastInsertId();
}

/**
 * Pindahkan ujian yang terdeteksi IT (dari nama mapel / judul, mis. hasil import)
 * ke mapel berkode IT. Mengembalikan jumlah ujian yang dipindahkan.
 */
function assignItExams(PDO $pdo): int
{
    $rows = $pdo->query('SELECT e.id, e.judul, s.kode, s.name FROM exams e LEFT JOIN subjects s ON s.id = e.subject_id')->fetchAll();
    $targets = [];
    foreach ($rows as $r) {
        if (strtoupper(trim((string) $r['kode'])) === 'IT') {
            continue;
        }
        if (looksLikeIt($r['name']) || looksLikeIt($r['kode']) || looksLikeIt($r['judul'])) {
            $targets[] = (int) $r['id'];
        }
    }
    if (!$targets) {
        return 0;
    }
    $itId = itSubjectId($pdo);
    $upd = $pdo->prepare('UPDATE exams SET subject_id = ? WHERE id = ?');
    foreach ($targets as $id) {
        $upd->execute([$itId, $id]);
    }
    return count($targets);
}

/**
 * Status ketuntasan: persentase poin yang diperoleh dibandingkan KKM (skala 0-100).
 */
function nilaiStatus(float $totalPoin, float $maxPoin, float $kkm): string
{
    $persen = $maxPoin > 0 ? $totalPoin / $maxPoin * 100 : 0.0;
    return round($persen, 2) >= $kkm ? 'lulus' : 'remedial';
}

function ensureSchema(PDO $pdo, string $dbName): void
{
    $marker = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'cbt_schema_' . SCHEMA_VERSION . '_' . hash('sha256', $dbName . '|' . __DIR__) . '.ok';
    if (is_file($marker)) {
        return;
    }

    $hasColumn = function (string $table, string $column) use ($pdo): bool {
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?');
        $stmt->execute([$table, $column]);
        return (int) $stmt->fetchColumn() > 0;
    };

    try {
        if (!$hasColumn('users', 'must_change_password')) {
            $pdo->exec('ALTER TABLE users ADD COLUMN must_change_password TINYINT(1) NOT NULL DEFAULT 0 AFTER status');
        }
        $pdo->exec('CREATE TABLE IF NOT EXISTS password_reset_requests (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT UNSIGNED NOT NULL,
            status ENUM(\'pending\',\'done\',\'rejected\') NOT NULL DEFAULT \'pending\',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            handled_by BIGINT UNSIGNED NULL,
            handled_at DATETIME NULL,
            KEY idx_prr_status (status),
            KEY idx_prr_user (user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
        $pdo->exec('CREATE TABLE IF NOT EXISTS audit_logs (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT UNSIGNED NULL,
            action VARCHAR(50) NOT NULL,
            target_type VARCHAR(30) NULL,
            target_id BIGINT UNSIGNED NULL,
            description VARCHAR(500) NULL,
            ip VARCHAR(45) NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            KEY idx_audit_created (created_at),
            KEY idx_audit_user (user_id),
            KEY idx_audit_action (action)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
        // v3: role Admin + satu user bisa memiliki beberapa role
        $roleType = (string) $pdo->query("SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'")->fetchColumn();
        if (!str_contains($roleType, "'admin'")) {
            $pdo->exec("ALTER TABLE users MODIFY role ENUM('super_admin','admin','guru','santri') NOT NULL DEFAULT 'santri'");
        }
        $pdo->exec('CREATE TABLE IF NOT EXISTS user_roles (
            user_id BIGINT UNSIGNED NOT NULL,
            role ENUM(\'super_admin\',\'admin\',\'guru\',\'santri\') NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (user_id, role),
            KEY idx_user_roles_role (role)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
        $pdo->exec('INSERT IGNORE INTO user_roles (user_id, role) SELECT id, role FROM users');
        // v4: nilai = jumlah poin yang diperoleh (bukan persentase)
        $nilaiType = (string) $pdo->query("SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'exam_results' AND COLUMN_NAME = 'nilai'")->fetchColumn();
        if ($nilaiType === 'decimal(5,2)') {
            $pdo->exec('ALTER TABLE exam_results MODIFY nilai DECIMAL(8,2) NOT NULL DEFAULT 0.00');
        }
        $pdo->exec('UPDATE exam_results SET nilai = total_poin');
        // v5: tambahan waktu per sesi (diberikan pengawas dari halaman Pantau Ujian)
        if (!$hasColumn('exam_sessions', 'extra_seconds')) {
            $pdo->exec('ALTER TABLE exam_sessions ADD COLUMN extra_seconds INT UNSIGNED NOT NULL DEFAULT 0 AFTER remaining_seconds');
        }
        // v6: nilai praktek (mapel IT) — poin maksimal per ujian & poin praktek per santri
        if (!$hasColumn('exams', 'poin_praktek_maks')) {
            $pdo->exec('ALTER TABLE exams ADD COLUMN poin_praktek_maks DECIMAL(6,2) NOT NULL DEFAULT 0.00 AFTER kkm');
        }
        if (!$hasColumn('exam_results', 'poin_praktek')) {
            $pdo->exec('ALTER TABLE exam_results ADD COLUMN poin_praktek DECIMAL(6,2) NULL DEFAULT NULL AFTER max_poin');
        }
        // v7: ujian hasil import yang mapelnya IT (terdeteksi dari nama mapel / judul) → mapel kode IT
        $moved = assignItExams($pdo);
        if ($moved > 0) {
            error_log("CBT schema v7: $moved ujian dipindahkan ke mapel IT");
        }
        // v8: indeks pelanggaran per santri (dipakai /auth/me.php & Pantau Ujian; tanpa indeks
        // tabel dipindai penuh di setiap request santri)
        $hasIdx = $pdo->query("SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE()
                               AND TABLE_NAME = 'exam_violations' AND INDEX_NAME = 'idx_violations_student_exam'")->fetchColumn();
        if ((int) $hasIdx === 0) {
            $pdo->exec('ALTER TABLE exam_violations ADD KEY idx_violations_student_exam (student_id, exam_id)');
        }
        // v9: waktu "Buka lagi" baru mulai berjalan saat santri masuk lagi ke ujian
        if (!$hasColumn('exam_sessions', 'resume_seconds')) {
            $pdo->exec('ALTER TABLE exam_sessions ADD COLUMN resume_seconds INT UNSIGNED NOT NULL DEFAULT 0 AFTER extra_seconds');
        }
        @file_put_contents($marker, date('c'));
    } catch (PDOException $e) {
        error_log('CBT schema migration error: ' . $e->getMessage());
    }
}

/**
 * Catat aktivitas penting ke audit_logs. Tidak pernah menggagalkan request.
 */
function auditLog(string $action, string $description, ?string $targetType = null, ?int $targetId = null, ?int $actorId = null): void
{
    try {
        db()->prepare('INSERT INTO audit_logs (user_id, action, target_type, target_id, description, ip) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([
                $actorId ?? currentUserId(),
                $action,
                $targetType,
                $targetId,
                mb_substr($description, 0, 500),
                substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45),
            ]);
    } catch (Throwable $e) {
        error_log('CBT audit log error: ' . $e->getMessage());
    }
}

function userLabel(int $userId): string
{
    $stmt = db()->prepare('SELECT nama_lengkap, username FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([$userId]);
    $u = $stmt->fetch();
    return $u ? ($u['nama_lengkap'] . ' (@' . $u['username'] . ')') : ('user #' . $userId);
}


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
    session_start();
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
        $pdo = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        // Samakan zona waktu MySQL dengan PHP agar NOW() dan time() konsisten
        $pdo->exec("SET time_zone = '" . date('P') . "'");
        ensureSchema($pdo, $name);
    } catch (PDOException $e) {
        http_response_code(500);
        error_log('CBT DB connect error: ' . $e->getMessage());
        echo json_encode(['success' => false, 'message' => env('APP_DEBUG', '') === '1' ? 'Koneksi database gagal: ' . $e->getMessage() : 'Koneksi database gagal.']);
        exit;
    }

    return $pdo;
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
    return $user ?: null;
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

function requireAdmin(): array
{
    $user = requireAuth();
    if (!in_array($user['role'], ['guru', 'super_admin'], true)) {
        fail('Forbidden', 403);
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

    if ($user['role'] === 'santri') {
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
    } elseif ($user['role'] === 'guru') {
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
    return in_array($user['role'], ['guru', 'super_admin'], true);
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
 * Batas akhir pengerjaan sesi (timestamp): durasi sejak mulai, dibatasi jam selesai ujian.
 */
function sessionDeadline(array $session, array $exam): int
{
    $started = strtotime((string) $session['started_at']) ?: time();
    $deadline = $started + ((int) $exam['durasi']) * 60;
    $window = examWindow($exam);
    if ($window !== null && $window[1] > $started) {
        $deadline = min($deadline, $window[1]);
    }
    return $deadline;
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

const SCHEMA_VERSION = 2;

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


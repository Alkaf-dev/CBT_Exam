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
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(['success' => false, 'message' => 'Koneksi database gagal: ' . $e->getMessage()]);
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

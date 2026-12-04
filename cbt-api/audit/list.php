<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

// Log aktivitas: khusus Super Admin
method('GET');
requireSuperAdmin();

$perPage = 50;
$page = max(1, (int) ($_GET['page'] ?? 1));
$where = [];
$params = [];

$q = trim((string) ($_GET['q'] ?? ''));
if ($q !== '') {
    $where[] = '(a.description LIKE ? OR u.nama_lengkap LIKE ? OR u.username LIKE ?)';
    array_push($params, "%$q%", "%$q%", "%$q%");
}
$action = trim((string) ($_GET['action'] ?? ''));
if ($action !== '') {
    $where[] = 'a.action LIKE ?';
    $params[] = $action . '%';
}
$from = (string) ($_GET['from'] ?? '');
if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $from)) {
    $where[] = 'a.created_at >= ?';
    $params[] = "$from 00:00:00";
}
$to = (string) ($_GET['to'] ?? '');
if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) {
    $where[] = 'a.created_at <= ?';
    $params[] = "$to 23:59:59";
}

$whereSql = $where ? 'WHERE ' . implode(' AND ', $where) : '';

$count = db()->prepare("SELECT COUNT(*) FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id $whereSql");
$count->execute($params);
$total = (int) $count->fetchColumn();

$stmt = db()->prepare("SELECT a.*, u.nama_lengkap AS actor_name, u.username AS actor_username, u.role AS actor_role
                       FROM audit_logs a
                       LEFT JOIN users u ON u.id = a.user_id
                       $whereSql
                       ORDER BY a.id DESC
                       LIMIT $perPage OFFSET " . (($page - 1) * $perPage));
$stmt->execute($params);

$rows = array_map(fn($r) => [
    'id' => (int) $r['id'],
    'action' => $r['action'],
    'description' => $r['description'],
    'target_type' => $r['target_type'],
    'target_id' => $r['target_id'] !== null ? (int) $r['target_id'] : null,
    'ip' => $r['ip'],
    'created_at' => $r['created_at'],
    'actor' => $r['user_id'] !== null ? [
        'id' => (int) $r['user_id'],
        'nama' => $r['actor_name'],
        'username' => $r['actor_username'],
        'role' => $r['actor_role'],
    ] : null,
], $stmt->fetchAll());

ok([
    'rows' => $rows,
    'page' => $page,
    'per_page' => $perPage,
    'total' => $total,
    'total_pages' => max(1, (int) ceil($total / $perPage)),
], 'OK');

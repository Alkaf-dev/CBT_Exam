<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

// Riwayat pelanggaran semua santri.
// Super Admin & Admin: semua ujian. Guru: hanya ujian miliknya / mapel yang ia ampu.
method('GET');
$user = requireAdmin();

$scope = isManager($user) ? '1 = 1' : guruExamScopeSql((int) $user['id'], 'e');
$fromSql = 'FROM exam_violations v
            JOIN exams e ON e.id = v.exam_id
            LEFT JOIN subjects sj ON sj.id = e.subject_id
            LEFT JOIN students st ON st.id = v.student_id
            LEFT JOIN users u ON u.id = st.user_id
            LEFT JOIN classes c ON c.id = st.class_id';

$perPage = 50;
$page = max(1, (int) ($_GET['page'] ?? 1));
$where = [$scope];
$params = [];

$q = trim((string) ($_GET['q'] ?? ''));
if ($q !== '') {
    $where[] = '(u.nama_lengkap LIKE ? OR u.username LIKE ? OR st.nis LIKE ?)';
    array_push($params, "%$q%", "%$q%", "%$q%");
}
$examId = (int) ($_GET['exam_id'] ?? 0);
if ($examId > 0) {
    $where[] = 'v.exam_id = ?';
    $params[] = $examId;
}
$classId = (int) ($_GET['class_id'] ?? 0);
if ($classId > 0) {
    $where[] = 'st.class_id = ?';
    $params[] = $classId;
}
$status = (string) ($_GET['status'] ?? '');
if ($status === 'aktif') {
    $where[] = 'v.is_resolved = 0';
} elseif ($status === 'direset') {
    $where[] = 'v.is_resolved = 1';
}
$from = (string) ($_GET['from'] ?? '');
if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $from)) {
    $where[] = 'v.created_at >= ?';
    $params[] = "$from 00:00:00";
}
$to = (string) ($_GET['to'] ?? '');
if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) {
    $where[] = 'v.created_at <= ?';
    $params[] = "$to 23:59:59";
}
$whereSql = 'WHERE ' . implode(' AND ', $where);

$count = db()->prepare("SELECT COUNT(*) $fromSql $whereSql");
$count->execute($params);
$total = (int) $count->fetchColumn();

$stmt = db()->prepare("SELECT v.id, v.exam_id, v.student_id, v.violation_type, v.description, v.created_at, v.is_resolved,
                              e.judul, e.deleted_at AS exam_deleted, sj.name AS mapel,
                              u.nama_lengkap, u.username, st.nis, c.name AS kelas
                       $fromSql $whereSql
                       ORDER BY v.created_at DESC, v.id DESC
                       LIMIT $perPage OFFSET " . (($page - 1) * $perPage));
$stmt->execute($params);

$rows = array_map(fn($r) => [
    'id' => (int) $r['id'],
    'exam_id' => (int) $r['exam_id'],
    'student_id' => (int) $r['student_id'],
    'nama' => $r['nama_lengkap'],
    'username' => $r['username'],
    'nis' => $r['nis'],
    'kelas' => $r['kelas'],
    'ujian' => $r['judul'],
    'mapel' => $r['mapel'],
    'ujian_dihapus' => $r['exam_deleted'] !== null,
    'violation_type' => $r['violation_type'],
    'description' => $r['description'],
    'created_at' => $r['created_at'],
    'sudah_direset' => (int) $r['is_resolved'] === 1,
], $stmt->fetchAll());

// Pilihan saringan: hanya ujian & kelas yang punya catatan pelanggaran (dalam cakupan akses)
$ujian = db()->query("SELECT e.id, e.judul, sj.name AS mapel, MAX(v.created_at) AS terakhir
                      $fromSql WHERE $scope
                      GROUP BY e.id, e.judul, sj.name
                      ORDER BY terakhir DESC")->fetchAll();
$kelas = db()->query("SELECT DISTINCT c.id, c.name, c.tingkat
                      $fromSql WHERE $scope AND c.id IS NOT NULL
                      ORDER BY CAST(c.tingkat AS UNSIGNED), c.name")->fetchAll();

ok([
    'rows' => $rows,
    'page' => $page,
    'per_page' => $perPage,
    'total' => $total,
    'total_pages' => max(1, (int) ceil($total / $perPage)),
    'ujian' => array_map(fn($u) => ['id' => (int) $u['id'], 'judul' => $u['judul'], 'mapel' => $u['mapel']], $ujian),
    'kelas' => array_map(fn($k) => ['id' => (int) $k['id'], 'name' => $k['name']], $kelas),
], 'OK');

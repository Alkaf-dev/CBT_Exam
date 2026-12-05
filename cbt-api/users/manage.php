<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

$user = requireAuth();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$isSuperAdmin = $user['role'] === 'super_admin';
$isManager = isManager($user);

// Semua role tiap user dalam sekali query
$rolesByUser = [];
foreach (db()->query('SELECT user_id, role FROM user_roles')->fetchAll() as $r) {
    $rolesByUser[(int) $r['user_id']][] = $r['role'];
}
$rolesOf = function (int $id, ?string $fallback = null) use ($rolesByUser): array {
    $roles = $rolesByUser[$id] ?? [];
    if ($fallback !== null && !in_array($fallback, $roles, true)) {
        $roles[] = $fallback;
    }
    return array_values(array_filter(ROLES, fn($r) => in_array($r, $roles, true)));
};
$canManage = function (int $id) use ($user, $rolesOf): bool {
    if ($user['role'] === 'super_admin') {
        return true;
    }
    if ($user['role'] !== 'admin') {
        return false;
    }
    return empty(array_intersect($rolesOf($id), ['admin', 'super_admin']));
};
$requireManageable = function (array $ids) use ($canManage): void {
    foreach ($ids as $tid) {
        if (!$canManage((int) $tid)) {
            fail('Admin hanya dapat mengelola akun guru dan santri.', 403);
        }
    }
};

if ($method === 'GET') {
    if (!isStaff($user)) {
        fail('Forbidden', 403);
    }
    $role = (string) ($_GET['role'] ?? '');
    $params = [];

    if ($role === 'santri') {
        $sql = 'SELECT u.id, u.username, u.email, u.role, u.status, u.nama_lengkap, u.nama_panggilan, u.avatar,
                       s.id AS student_id, s.nis, s.nisn, s.class_id, s.gender, c.name AS kelas, c.tingkat
                FROM users u
                LEFT JOIN students s ON s.user_id = u.id
                LEFT JOIN classes c ON c.id = s.class_id
                WHERE EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id AND ur.role = ?) AND u.deleted_at IS NULL
                ORDER BY u.nama_lengkap';
        $params = ['santri'];
    } elseif ($role === 'guru') {
        $sql = 'SELECT u.id, u.username, u.email, u.role, u.status, u.nama_lengkap, u.nama_panggilan, u.avatar,
                       t.id AS teacher_id, t.nip, t.phone
                FROM users u
                LEFT JOIN teachers t ON t.user_id = u.id
                WHERE EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id AND ur.role = ?) AND u.deleted_at IS NULL
                ORDER BY u.nama_lengkap';
        $params = ['guru'];
    } elseif (!$isManager) {
        fail('Hanya Super Admin atau Admin yang dapat melihat semua akun.', 403);
    } else {
        $sql = 'SELECT u.id, u.username, u.email, u.role, u.status, u.nama_lengkap, u.nama_panggilan, u.avatar,
                       u.last_login_at, u.last_active_at, u.created_at, u.must_change_password,
                       (SELECT MAX(pr.created_at) FROM password_reset_requests pr WHERE pr.user_id = u.id AND pr.status = \'pending\') AS reset_requested_at,
                       s.id AS student_id, s.nis, s.nisn, s.class_id, c.name AS kelas, c.tingkat,
                       t.id AS teacher_id, t.nip
                FROM users u
                LEFT JOIN students s ON s.user_id = u.id
                LEFT JOIN classes c ON c.id = s.class_id
                LEFT JOIN teachers t ON t.user_id = u.id
                WHERE u.deleted_at IS NULL
                ORDER BY u.nama_lengkap';
    }

    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $inProgress = [];
    $ipRows = db()->query("SELECT DISTINCT student_id FROM exam_sessions WHERE status = 'in_progress'")->fetchAll();
    foreach ($ipRows as $r) {
        $inProgress[(int) $r['student_id']] = true;
    }

    $teacherSubjects = [];
    if ($role === 'guru' || $role === '') {
        $ts = db()->query('SELECT teacher_id, subject_id FROM teacher_subjects')->fetchAll();
        foreach ($ts as $r) {
            $teacherSubjects[(int) $r['teacher_id']][] = (int) $r['subject_id'];
        }
    }

    $out = [];
    foreach ($rows as $r) {
        $status = $r['status'];
        if ($role === 'santri' && isset($r['student_id']) && isset($inProgress[(int) $r['student_id']]) && $status === 'active') {
            $status = 'in_progress';
        }
        $item = [
            'id' => (int) $r['id'],
            'username' => $r['username'],
            'email' => $r['email'],
            'role' => $r['role'],
            'roles' => $rolesOf((int) $r['id'], $r['role']),
            'status' => $status,
            'nama_lengkap' => $r['nama_lengkap'],
            'nama_panggilan' => $r['nama_panggilan'],
            'avatar' => $r['avatar'],
            'nis' => $r['nis'] ?? null,
            'nisn' => $r['nisn'] ?? null,
            'nip' => $r['nip'] ?? null,
            'kelas' => $r['kelas'] ?? null,
            'tingkat' => $r['tingkat'] ?? null,
            'class_id' => isset($r['class_id']) && $r['class_id'] !== null ? (int) $r['class_id'] : null,
            'student_id' => isset($r['student_id']) && $r['student_id'] !== null ? (int) $r['student_id'] : null,
            'teacher_id' => isset($r['teacher_id']) && $r['teacher_id'] !== null ? (int) $r['teacher_id'] : null,
        ];
        if ($role === 'guru' || ($role === '' && in_array('guru', $item['roles'], true))) {
            $item['subject_ids'] = $teacherSubjects[(int) ($r['teacher_id'] ?? 0)] ?? [];
        }
        if ($role === '') {
            $lastActive = $r['last_active_at'] ? strtotime((string) $r['last_active_at']) : false;
            $item['last_login_at'] = $r['last_login_at'];
            $item['created_at'] = $r['created_at'];
            $item['is_online'] = $lastActive !== false && (time() - $lastActive) <= 90;
            $item['must_change_password'] = (int) $r['must_change_password'] === 1;
            $item['reset_requested_at'] = $r['reset_requested_at'];
            $item['can_manage'] = $canManage((int) $r['id']);
        }
        $out[] = $item;
    }

    ok($out, 'OK');
}

if ($method === 'POST') {
    if (!$isManager) {
        fail('Hanya Super Admin atau Admin yang dapat menambah user.', 403);
    }

    $roles = rolesFromInput('santri');
    $notAllowed = array_diff($roles, assignableRoles($user));
    if (!empty($notAllowed)) {
        fail('Anda tidak dapat memberikan role: ' . implode(', ', array_map(fn($r) => ROLE_LABELS[$r], $notAllowed)) . '.', 403);
    }
    $primary = (string) input('primary_role', '');
    $isSantri = in_array('santri', $roles, true);
    $isGuru = in_array('guru', $roles, true);

    $namaLengkap = trim((string) input('nama_lengkap', ''));
    $email = trim((string) input('email', '')) ?: null;
    if ($namaLengkap === '') {
        fail('nama_lengkap wajib diisi.');
    }

    $nis = trim((string) input('nis', ''));
    $nip = trim((string) input('nip', ''));
    $username = trim((string) input('username', ''));
    if ($username === '') {
        if ($isGuru && !$isSantri) {
            $username = $nip !== '' ? $nip : ($email ? explode('@', $email)[0] : 'guru' . time());
        } else {
            $username = $email ? explode('@', $email)[0] : ($nis !== '' ? $nis : 'user' . time());
        }
    }

    $chk = db()->prepare('SELECT id FROM users WHERE username = ? LIMIT 1');
    $chk->execute([$username]);
    if ($chk->fetch()) {
        fail('Username sudah digunakan.', 409);
    }
    if ($email !== null) {
        $chkEmail = db()->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
        $chkEmail->execute([$email]);
        if ($chkEmail->fetch()) {
            fail('Email sudah digunakan.', 409);
        }
    }

    $password = (string) input('password', '');
    if ($password === '') {
        $password = $isSantri ? DEFAULT_SANTRI_PASSWORD : 'GuruCBT2026!';
    }

    $namaPanggilan = trim((string) input('nama_panggilan', '')) ?: null;

    db()->beginTransaction();
    try {
        $ins = db()->prepare('INSERT INTO users (username, email, password_hash, role, nama_lengkap, nama_panggilan, status, must_change_password)
                              VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        $ins->execute([
            $username,
            $email,
            password_hash($password, PASSWORD_BCRYPT),
            $roles[0],
            $namaLengkap,
            $namaPanggilan,
            'active',
            $roles === ['santri'] ? 0 : 1, // santri tidak dipaksa ganti password
        ]);
        $userId = (int) db()->lastInsertId();

        if ($isSantri) {
            $classId = input('class_id');
            $classId = ($classId === '' || $classId === null) ? null : (int) $classId;
            $st = db()->prepare('INSERT INTO students (user_id, class_id, nis, nisn) VALUES (?, ?, ?, ?)');
            $st->execute([
                $userId,
                $classId,
                $nis !== '' ? $nis : $username,
                trim((string) input('nisn', '')) ?: null,
            ]);
        }
        if ($isGuru) {
            $t = db()->prepare('INSERT INTO teachers (user_id, nip) VALUES (?, ?)');
            $t->execute([$userId, $nip !== '' ? $nip : null]);
            $teacherId = (int) db()->lastInsertId();

            $subjectIds = input('subject_ids', []);
            if (is_array($subjectIds)) {
                $sq = db()->prepare('INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)');
                foreach (array_unique(array_map('intval', $subjectIds)) as $sid) {
                    $sq->execute([$teacherId, $sid]);
                }
            }
        }
        $roles = syncUserRoles($userId, $roles, $primary !== '' ? $primary : null);

        db()->commit();
        $roleText = implode(' + ', array_map(fn($r) => ROLE_LABELS[$r], $roles));
        auditLog('user_create', "Menambah user $namaLengkap (@$username) sebagai $roleText", 'user', $userId);
        ok(['id' => $userId], 'User berhasil dibuat.');
    } catch (Throwable $e) {
        db()->rollBack();
        fail('Gagal membuat user: ' . $e->getMessage(), 500);
    }
}

if ($method === 'PUT' || $method === 'PATCH') {
    // Guru hanya boleh memperbarui mapel miliknya sendiri; selebihnya khusus pengelola
    if (!$isManager && !((string) input('action', '') === 'update_subjects' && $user['role'] === 'guru')) {
        fail('Hanya Super Admin atau Admin yang dapat mengubah data user.', 403);
    }

    if ((string) input('action', '') === 'bulk_status') {
        $status = (string) input('status', '');
        $ids = array_values(array_filter(array_map('intval', (array) input('ids', [])), fn($v) => $v > 0 && $v !== (int) $user['id']));
        if (!in_array($status, ['active', 'suspended'], true) || empty($ids)) {
            fail('Status dan daftar user wajib diisi.');
        }
        $requireManageable($ids);
        $ph = implode(',', array_fill(0, count($ids), '?'));
        db()->prepare("UPDATE users SET status = ?, updated_at = NOW() WHERE id IN ($ph) AND deleted_at IS NULL")
            ->execute(array_merge([$status], $ids));
        auditLog('user_bulk_status', ($status === 'suspended' ? 'Suspend' : 'Aktifkan') . ' ' . count($ids) . ' user (ID: ' . implode(', ', $ids) . ')', 'user');
        ok(['count' => count($ids)], count($ids) . ' user diperbarui.');
    }

    if ((string) input('action', '') === 'require_password_change') {
        $ids = array_values(array_filter(array_map('intval', (array) input('ids', [])), fn($v) => $v > 0 && $v !== (int) $user['id']));
        if (empty($ids)) {
            fail('Daftar user wajib diisi.');
        }
        $requireManageable($ids);
        $ph = implode(',', array_fill(0, count($ids), '?'));
        db()->prepare("UPDATE users SET must_change_password = 1, updated_at = NOW() WHERE id IN ($ph) AND deleted_at IS NULL")->execute($ids);
        auditLog('user_require_password_change', 'Mewajibkan ganti password untuk ' . count($ids) . ' user', 'user');
        ok(['count' => count($ids)], count($ids) . ' user wajib ganti password saat login berikutnya.');
    }

    $id = (int) input('id', 0);
    if ($id <= 0) {
        fail('id wajib diisi.');
    }

    $action = (string) input('action', '');

    $targetStmt = db()->prepare('SELECT role FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1');
    $targetStmt->execute([$id]);
    $targetRole = $targetStmt->fetchColumn();
    if ($action === 'update_subjects' && !$isManager) {
        $own = db()->prepare('SELECT id FROM teachers WHERE user_id = ? LIMIT 1');
        $own->execute([(int) $user['id']]);
        $ownTeacherId = (int) $own->fetchColumn();
        if ($id !== (int) $user['id'] && $ownTeacherId !== $id) {
            fail('Guru hanya dapat mengubah mapel miliknya sendiri.', 403);
        }
    } elseif ($targetRole === false && $action !== 'update_subjects') {
        fail('User tidak ditemukan.', 404);
    } elseif ($id !== (int) $user['id'] && $action !== 'update_subjects' && !$canManage($id)) {
        fail('Admin hanya dapat mengelola akun guru dan santri.', 403);
    }

    if ($action === 'update_subjects') {
        $stmt = db()->prepare('SELECT id FROM teachers WHERE user_id = ? LIMIT 1');
        $stmt->execute([$id]);
        $teacherId = $stmt->fetchColumn();
        if ($teacherId === false) {
            $stmt = db()->prepare('SELECT id FROM teachers WHERE id = ? LIMIT 1');
            $stmt->execute([$id]);
            $teacherId = $stmt->fetchColumn();
        }
        if ($teacherId === false) {
            fail('Guru tidak ditemukan.', 404);
        }

        db()->prepare('DELETE FROM teacher_subjects WHERE teacher_id = ?')->execute([(int) $teacherId]);
        $subjectIds = input('subject_ids', []);
        if (is_array($subjectIds)) {
            $sq = db()->prepare('INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)');
            foreach ($subjectIds as $sid) {
                $sq->execute([(int) $teacherId, (int) $sid]);
            }
        }
        ok(null, 'Mata pelajaran guru diperbarui.');
    }

    if ($action === 'unsuspend_student') {
        db()->prepare("UPDATE users SET status = 'active', updated_at = NOW() WHERE id = ?")->execute([$id]);
        auditLog('user_unsuspend', 'Mengaktifkan kembali ' . userLabel($id), 'user', $id);
        ok(null, 'Santri diaktifkan kembali.');
    }

    if ($action === 'dismiss_reset_request') {
        db()->prepare("UPDATE password_reset_requests SET status = 'rejected', handled_by = ?, handled_at = NOW() WHERE user_id = ? AND status = 'pending'")
            ->execute([(int) $user['id'], $id]);
        auditLog('password_reset_dismiss', 'Mengabaikan permintaan reset password ' . userLabel($id), 'user', $id);
        ok(null, 'Permintaan reset diabaikan.');
    }

    $fields = [];
    $values = [];
    foreach (['nama_lengkap', 'nama_panggilan', 'email'] as $f) {
        $v = input($f);
        if ($v !== null) {
            $v = trim((string) $v);
            if ($f === 'nama_lengkap' && $v === '') {
                fail('nama_lengkap wajib diisi.');
            }
            if ($f === 'email' && $v !== '') {
                $dup = db()->prepare('SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1');
                $dup->execute([$v, $id]);
                if ($dup->fetch()) {
                    fail('Email sudah digunakan user lain.', 409);
                }
            }
            $fields[] = "$f = ?";
            $values[] = ($v === '' && $f !== 'nama_lengkap') ? null : $v;
        }
    }
    $pw = input('password');
    $passwordReset = is_string($pw) && $pw !== '';
    if ($passwordReset) {
        $fields[] = 'password_hash = ?';
        $values[] = password_hash($pw, PASSWORD_BCRYPT);
        if ($id !== (int) $user['id'] && $rolesOf($id, $targetRole === false ? null : (string) $targetRole) !== ['santri']) {
            // Password dari admin untuk staf hanya sementara: wajib diganti saat login.
            // Santri tidak dipaksa; mereka bisa menggantinya sendiri lewat menu profil.
            $fields[] = 'must_change_password = 1';
        }
    }
    if (in_array((string) input('status', ''), ['active', 'suspended'], true)) {
        if ($id === (int) $user['id'] && (string) input('status') === 'suspended') {
            fail('Tidak dapat menyuspend akun sendiri.', 400);
        }
        $fields[] = 'status = ?';
        $values[] = (string) input('status');
    }

    $newRoles = rolesFromInput();
    $newPrimary = input('primary_role');
    $oldRoles = $rolesOf($id, $targetRole === false ? null : (string) $targetRole);
    $rolesChanged = false;
    if ($newRoles !== null || $newPrimary !== null) {
        $newRoles = $newRoles ?? $oldRoles;
        $newPrimary = $newPrimary !== null ? (string) $newPrimary : (string) $targetRole;
        if (!in_array($newPrimary, $newRoles, true)) {
            $newPrimary = array_values(array_filter(ROLES, fn($r) => in_array($r, $newRoles, true)))[0];
        }
        $sortedNew = array_values(array_filter(ROLES, fn($r) => in_array($r, $newRoles, true)));
        if ($sortedNew !== $oldRoles || $newPrimary !== $targetRole) {
            $isSelf = $id === (int) $user['id'];
            // Akun sendiri boleh ditambah role lain, tapi role pengelolanya (Super Admin/Admin)
            // tidak boleh dicabut sendiri agar tidak terkunci dari aplikasi
            if ($isSelf) {
                foreach (['super_admin', 'admin'] as $keep) {
                    if (in_array($keep, $oldRoles, true) && !in_array($keep, $sortedNew, true)) {
                        fail('Role ' . ROLE_LABELS[$keep] . ' akun sendiri tidak dapat dicabut.', 400);
                    }
                }
            }
            // Super Admin: semua role. Admin: hanya memberi/mencabut role guru & santri
            $assignable = assignableRoles($user);
            $touched = array_merge(array_diff($sortedNew, $oldRoles), array_diff($oldRoles, $sortedNew));
            if (!empty(array_diff($touched, $assignable))) {
                fail('Anda tidak dapat memberikan atau mencabut role tersebut.', 403);
            }
            if ($newPrimary !== $targetRole && !in_array($newPrimary, $assignable, true) && !($isSelf && in_array($newPrimary, $oldRoles, true))) {
                fail('Anda tidak dapat menjadikan role tersebut sebagai role utama.', 403);
            }
            $rolesChanged = true;
        }
    }

    $beforeStmt = db()->prepare('SELECT role, status FROM users WHERE id = ? LIMIT 1');
    $beforeStmt->execute([$id]);
    $before = $beforeStmt->fetch() ?: [];

    if (!empty($fields)) {
        $values[] = $id;
        db()->prepare('UPDATE users SET ' . implode(', ', $fields) . ', updated_at = NOW() WHERE id = ?')->execute($values);
    }
    if ($rolesChanged) {
        $finalRoles = syncUserRoles($id, $newRoles, $newPrimary);
    }

    $label = userLabel($id);
    if ($passwordReset) {
        db()->prepare("UPDATE password_reset_requests SET status = 'done', handled_by = ?, handled_at = NOW() WHERE user_id = ? AND status = 'pending'")
            ->execute([(int) $user['id'], $id]);
        auditLog('password_reset', "Mereset password $label", 'user', $id);
    }
    if ($rolesChanged) {
        $fmt = fn(array $rs, string $p) => implode(' + ', array_map(fn($r) => ROLE_LABELS[$r] . ($r === $p ? '*' : ''), $rs));
        auditLog('user_role_change', "Mengubah role $label: " . $fmt($oldRoles, (string) $targetRole) . ' menjadi ' . $fmt($finalRoles, $newPrimary) . ' (* = role utama)', 'user', $id);
    }
    $newStatus = (string) input('status', '');
    if (in_array($newStatus, ['active', 'suspended'], true) && $newStatus !== ($before['status'] ?? $newStatus)) {
        auditLog('user_status', ($newStatus === 'suspended' ? 'Suspend ' : 'Aktifkan ') . $label, 'user', $id);
    }
    $changed = array_filter(['nama_lengkap', 'nama_panggilan', 'email', 'nis', 'nisn', 'class_id', 'nip', 'subject_ids'], fn($f) => input($f) !== null);
    if (!empty($changed)) {
        auditLog('user_update', "Mengubah data $label (" . implode(', ', $changed) . ')', 'user', $id);
    }

    if (input('class_id') !== null) {
        $cid = input('class_id');
        db()->prepare('UPDATE students SET class_id = ? WHERE user_id = ?')
            ->execute([($cid === '' || $cid === null) ? null : (int) $cid, $id]);
    }
    $nis = input('nis');
    if (is_string($nis) && trim($nis) !== '') {
        db()->prepare('UPDATE students SET nis = ? WHERE user_id = ?')->execute([trim($nis), $id]);
    }
    if (input('nisn') !== null) {
        $nisn = trim((string) input('nisn'));
        db()->prepare('UPDATE students SET nisn = ? WHERE user_id = ?')->execute([$nisn !== '' ? $nisn : null, $id]);
    }
    if ($isManager && input('nip') !== null) {
        $nipVal = trim((string) input('nip'));
        db()->prepare('UPDATE teachers SET nip = ? WHERE user_id = ?')->execute([$nipVal !== '' ? $nipVal : null, $id]);
    }
    $subjectIds = input('subject_ids');
    if ($isManager && is_array($subjectIds)) {
        $ts = db()->prepare('SELECT id FROM teachers WHERE user_id = ? LIMIT 1');
        $ts->execute([$id]);
        $teacherId = $ts->fetchColumn();
        if ($teacherId !== false) {
            db()->prepare('DELETE FROM teacher_subjects WHERE teacher_id = ?')->execute([(int) $teacherId]);
            $sq = db()->prepare('INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)');
            foreach (array_unique(array_map('intval', $subjectIds)) as $sid) {
                $sq->execute([(int) $teacherId, $sid]);
            }
        }
    }

    ok(null, 'User diperbarui.');
}

if ($method === 'DELETE') {
    if (!$isManager) {
        fail('Hanya Super Admin atau Admin yang dapat menghapus user.', 403);
    }
    $bulkIds = input('ids');
    if (is_array($bulkIds)) {
        $ids = array_values(array_filter(array_map('intval', $bulkIds), fn($v) => $v > 0 && $v !== (int) $user['id']));
        if (empty($ids)) {
            fail('Daftar user wajib diisi.');
        }
        $requireManageable($ids);
        $ph = implode(',', array_fill(0, count($ids), '?'));
        db()->prepare("UPDATE users SET deleted_at = NOW(), updated_at = NOW() WHERE id IN ($ph)")->execute($ids);
        auditLog('user_bulk_delete', 'Menghapus ' . count($ids) . ' user (ID: ' . implode(', ', $ids) . ')', 'user');
        ok(['count' => count($ids)], count($ids) . ' user dihapus.');
    }

    $id = (int) ($_GET['id'] ?? input('id', 0));
    if ($id <= 0) {
        fail('id wajib diisi.');
    }
    if ($id === (int) $user['id']) {
        fail('Tidak dapat menghapus akun sendiri.', 400);
    }
    $requireManageable([$id]);
    $label = userLabel($id);
    db()->prepare('UPDATE users SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?')->execute([$id]);
    auditLog('user_delete', "Menghapus $label", 'user', $id);
    ok(null, 'User dihapus.');
}

fail('Method not allowed', 405);

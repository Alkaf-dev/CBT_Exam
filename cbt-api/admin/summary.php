<?php

declare(strict_types=1);

/**
 * Ringkasan "perlu tindakan" untuk dashboard & lencana sidebar staf.
 * Guru hanya melihat ujian miliknya; data akun (reset password, suspend) khusus pengelola.
 */

require __DIR__ . '/../_bootstrap.php';

method('GET');
$user = requireAdmin();
$manager = isManager($user);
$uid = (int) $user['id'];

// Batasi ke ujian guru (miliknya atau dari mapel yang ia ampu) bila bukan pengelola
$scope = $manager ? '' : ' AND ' . guruExamScopeSql($uid);

// Soal yang butuh koreksi manual: esai, atau isian tanpa kunci
const NEEDS_MANUAL = "EXISTS (SELECT 1 FROM questions q WHERE q.exam_id = e.id
    AND (q.tipe = 'esai' OR (q.tipe = 'isian' AND (q.kunci_text IS NULL OR TRIM(q.kunci_text) = ''))))";

$count = fn (string $sql): int => (int) db()->query($sql)->fetchColumn();

$draftSiapAktivasi = $count("SELECT COUNT(*) FROM exams e WHERE e.deleted_at IS NULL AND e.status = 'draft'$scope
    AND EXISTS (SELECT 1 FROM questions q WHERE q.exam_id = e.id)");
$draftTanpaSoal = $count("SELECT COUNT(*) FROM exams e WHERE e.deleted_at IS NULL AND e.status = 'draft'$scope
    AND NOT EXISTS (SELECT 1 FROM questions q WHERE q.exam_id = e.id)");
// Berlangsung = aktif & sekarang di dalam jadwal; terjadwal = aktif tetapi belum mulai
$now = time();
$berlangsung = 0;
$terjadwal = 0;
foreach (db()->query("SELECT e.* FROM exams e WHERE e.deleted_at IS NULL AND e.status = 'aktif'$scope")->fetchAll() as $ex) {
    $w = examWindow($ex);
    if ($w === null || ($w[0] <= $now && $now <= $w[1])) {
        $berlangsung++;
    } elseif ($w[0] > $now) {
        $terjadwal++;
    }
}
$perluKoreksi = $count("SELECT COUNT(*) FROM exam_sessions s JOIN exams e ON e.id = s.exam_id
    WHERE e.deleted_at IS NULL AND s.status = 'submitted'$scope AND " . NEEDS_MANUAL);
$totalUjian = $count("SELECT COUNT(*) FROM exams e WHERE e.deleted_at IS NULL$scope");
$pelanggaranHariIni = $count("SELECT COUNT(*) FROM exam_violations v JOIN exams e ON e.id = v.exam_id
    WHERE DATE(v.created_at) = CURDATE()$scope");

$resetPassword = 0;
$santriSuspend = 0;
if ($manager) {
    $resetPassword = $count("SELECT COUNT(DISTINCT pr.user_id) FROM password_reset_requests pr
        JOIN users u ON u.id = pr.user_id AND u.deleted_at IS NULL WHERE pr.status = 'pending'");
    $santriSuspend = $count("SELECT COUNT(*) FROM users u WHERE u.deleted_at IS NULL AND u.status = 'suspended'
        AND EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role = 'santri')");
}

ok([
    'total_ujian' => $totalUjian,
    'ujian_berlangsung' => $berlangsung,
    'ujian_terjadwal' => $terjadwal,
    'draft_siap_aktivasi' => $draftSiapAktivasi,
    'draft_tanpa_soal' => $draftTanpaSoal,
    'perlu_koreksi' => $perluKoreksi,
    'pelanggaran_hari_ini' => $pelanggaranHariIni,
    'reset_password' => $resetPassword,
    'santri_suspend' => $santriSuspend,
    'bisa_kelola_akun' => $manager,
]);

<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

method('GET');

// Rekap jawaban semua santri: hanya untuk guru/admin
$user = requireAdmin();

$examId = (int) ($_GET['exam_id'] ?? 0);
if ($examId <= 0) {
    fail('exam_id wajib diisi.');
}
requireExamAccess($user, $examId);

$q = db()->prepare('SELECT id, tipe, pertanyaan, urutan FROM questions WHERE exam_id = ? ORDER BY urutan, id');
$q->execute([$examId]);
$questions = $q->fetchAll();

$totalByType = ['pg' => 0, 'pg-kompleks' => 0, 'isian' => 0, 'esai' => 0];
foreach ($questions as $qRow) {
    if (isset($totalByType[$qRow['tipe']])) {
        $totalByType[$qRow['tipe']]++;
    }
}

$typeLabels = [
    'pg' => 'Pilihan Ganda',
    'pg-kompleks' => 'PG Kompleks',
    'isian' => 'Isian Singkat',
    'esai' => 'Esai',
];

$sess = db()->prepare("SELECT es.*, st.nis, c.name AS kelas, u.nama_lengkap AS name
                       FROM exam_sessions es
                       JOIN students st ON st.id = es.student_id
                       LEFT JOIN classes c ON c.id = st.class_id
                       JOIN users u ON u.id = st.user_id
                       WHERE es.exam_id = ?
                       ORDER BY u.nama_lengkap");
$sess->execute([$examId]);
$sessions = $sess->fetchAll();

$out = [];
foreach ($sessions as $s) {
    $sessionId = (int) $s['id'];

    $a = db()->prepare('SELECT * FROM exam_answers WHERE session_id = ?');
    $a->execute([$sessionId]);
    $answersByQ = [];
    foreach ($a->fetchAll() as $ans) {
        $answersByQ[(int) $ans['question_id']] = $ans;
    }

    $answered = [];
    $counts = ['pg' => 0, 'pg-kompleks' => 0, 'isian' => 0, 'esai' => 0];

    foreach ($questions as $qRow) {
        $qid = (int) $qRow['id'];
        $ans = $answersByQ[$qid] ?? null;
        if ($ans === null) {
            continue;
        }

        $selected = [];
        if ($ans['selected_option_ids'] !== null) {
            $decoded = json_decode((string) $ans['selected_option_ids'], true);
            if (is_array($decoded)) {
                $selected = array_map('intval', $decoded);
            }
        }

        $hasAnswer = !empty($selected) || ($ans['answer_text'] !== null && trim((string) $ans['answer_text']) !== '');
        if (!$hasAnswer) {
            continue;
        }

        $tipe = $qRow['tipe'];
        if (isset($counts[$tipe])) {
            $counts[$tipe]++;
        }

        if ($tipe === 'pg' || $tipe === 'pg-kompleks') {
            $o = db()->prepare('SELECT id, teks_opsi FROM question_options WHERE question_id = ? ORDER BY urutan, id');
            $o->execute([$qid]);
            $options = $o->fetchAll();
            $labels = array_map(function ($o) use ($selected) {
                return (in_array((int) $o['id'], $selected, true) ? '✓ ' : '') . $o['teks_opsi'];
            }, $options);
            $display = implode(', ', array_filter($labels, fn($l) => str_starts_with($l, '✓ ')));
            $display = $display !== '' ? $display : implode(', ', $labels);
        } else {
            $display = trim((string) ($ans['answer_text'] ?? ''));
        }

        $answered[] = [
            'question_id' => $qid,
            'nomor' => (int) $qRow['urutan'],
            'type_label' => $typeLabels[$tipe] ?? $tipe,
            'tipe' => $tipe,
            'pertanyaan' => $qRow['pertanyaan'],
            'display_answer' => $display !== '' ? $display : '(kosong)',
        ];
    }

    usort($answered, fn($a, $b) => $a['nomor'] <=> $b['nomor']);

    $out[] = [
        'session_id' => $sessionId,
        'exam_id' => $examId,
        'student_id' => (int) $s['student_id'],
        'nis' => $s['nis'],
        'name' => $s['name'],
        'kelas' => $s['kelas'] ?? '',
        'session_status' => $s['status'],
        'summary' => $counts,
        'answers' => $answered,
    ];
}

ok($out, 'OK');

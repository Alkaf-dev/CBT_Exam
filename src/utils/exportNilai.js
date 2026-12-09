import { apiRequest } from '../api/client'

const STATUS_LABEL = {
  belum_mulai: 'Tidak mengikuti',
  mengerjakan: 'Belum mengumpulkan',
  selesai: 'Selesai',
  tersuspend: 'Tersuspend',
}

const safeName = (s) => String(s || '').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-').slice(0, 60)

/**
 * Unduh nilai satu ujian ke Excel: semua santri di kelas tujuan (termasuk yang tidak
 * mengikuti), satu sheet per kelas bila ujian untuk beberapa kelas.
 */
export async function exportNilaiUjian(exam) {
  const [resMon, resRes, XLSX] = await Promise.all([
    apiRequest(`/exams/monitor.php?exam_id=${exam.id}`),
    apiRequest(`/sessions/results.php?exam_id=${exam.id}`),
    import('xlsx'),
  ])
  const hasil = new Map((resRes.data || []).map((r) => [Number(r.student_id), r]))
  const santri = (resMon.data?.santri || []).slice().sort((a, b) =>
    String(a.kelas || '').localeCompare(String(b.kelas || ''), 'id', { numeric: true }) || a.nama.localeCompare(b.nama))

  const byKelas = new Map()
  santri.forEach((s) => {
    const k = s.kelas || 'Tanpa Kelas'
    if (!byKelas.has(k)) byKelas.set(k, [])
    byKelas.get(k).push(s)
  })

  // Mapel IT: nilai = Pilgan + Essai + Praktek
  const adaPraktek = String(exam.kode || '').trim().toUpperCase() === 'IT'
  const wb = XLSX.utils.book_new()
  byKelas.forEach((list, kelas) => {
    const rows = list.map((s, i) => {
      const r = hasil.get(Number(s.student_id))
      return {
        No: i + 1,
        'Nama Lengkap': s.nama,
        NIS: s.nis || '',
        Kelas: s.kelas || '',
        Status: r ? (r.session_status === 'submitted' ? 'Selesai (koreksi belum lengkap)' : 'Selesai') : STATUS_LABEL[s.status] || s.status,
        Pilgan: r ? Number(r.poin_pilgan) : '',
        Essai: r ? Number(r.poin_essai) : '',
        ...(adaPraktek ? { Praktek: r && r.poin_praktek !== null ? Number(r.poin_praktek) : '' } : {}),
        Nilai: r ? Number(r.nilai) : '',
        'Poin Maksimal': r ? Number(r.max_poin) : '',
        Benar: r ? r.jumlah_benar : '',
        Salah: r ? r.jumlah_salah : '',
        Kosong: r ? r.jumlah_kosong : '',
        Pelanggaran: s.pelanggaran || 0,
      }
    })
    const nilai = rows.map((r) => r.Nilai).filter((v) => typeof v === 'number')
    if (nilai.length > 0) {
      rows.push({})
      rows.push({ 'Nama Lengkap': 'Rata-rata kelas', Nilai: Math.round((nilai.reduce((a, b) => a + b, 0) / nilai.length) * 100) / 100 })
      rows.push({ 'Nama Lengkap': 'Nilai tertinggi', Nilai: Math.max(...nilai) })
      rows.push({ 'Nama Lengkap': 'Nilai terendah', Nilai: Math.min(...nilai) })
      rows.push({ 'Nama Lengkap': 'Mengikuti', Nilai: `${nilai.length} dari ${list.length} santri` })
    }
    const ws = XLSX.utils.json_to_sheet(rows)
    ws['!cols'] = [{ wch: 5 }, { wch: 32 }, { wch: 14 }, { wch: 8 }, { wch: 28 }, { wch: 8 }, { wch: 8 }, ...(adaPraktek ? [{ wch: 8 }] : []), { wch: 10 }, { wch: 13 }, { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 11 }]
    XLSX.utils.book_append_sheet(wb, ws, `Kelas ${kelas}`.slice(0, 31))
  })
  if (byKelas.size === 0) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{ Keterangan: 'Belum ada santri di kelas tujuan ujian ini' }]), 'Nilai')
  }

  const nama = [exam.mapel || exam.judul, exam.tipe, exam.kelas && `Kelas ${exam.kelas}`].filter(Boolean).join(' ')
  XLSX.writeFile(wb, `nilai-${safeName(nama)}.xlsx`)
}

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { SearchBar } from '../../components/atom/SearchBar'
import { apiRequest } from '../../api/client'

const REFRESH_MS = 10000

const STATUS = {
  belum_mulai: { label: 'Belum mulai', icon: 'fi-rr-time-quarter-to', cls: 'border-line bg-page text-th-grey' },
  mengerjakan: { label: 'Mengerjakan', icon: 'fi-rr-pen-clip', cls: 'border-th-blue-dark bg-th-blue/40 text-th-blue-darker' },
  selesai: { label: 'Selesai', icon: 'fi-rr-check-circle', cls: 'border-th-green-dark bg-th-green/30 text-ink' },
  tersuspend: { label: 'Tersuspend', icon: 'fi-rr-lock', cls: 'border-th-rose-dark bg-th-rose/30 text-th-rose-darker' },
}
const ORDER = ['tersuspend', 'mengerjakan', 'belum_mulai', 'selesai']

// Status ujian (bukan santri) untuk kartu ujian di bagian atas
const UJIAN_STATUS = {
  belum_mulai: { label: 'Belum mulai', cls: 'border-line bg-page text-th-grey' },
  berlangsung: { label: 'Berlangsung', cls: 'border-th-blue-dark bg-th-blue/40 text-th-blue-darker' },
  berakhir: { label: 'Berakhir', cls: 'border-th-green-dark bg-th-green/30 text-ink' },
}
const compareJadwal = (a, b) =>
  String(a.tanggal || '').localeCompare(String(b.tanggal || '')) || String(a.jam_mulai || '').localeCompare(String(b.jam_mulai || ''))
// "2026-12-10" -> "Kamis, 10 Des 2026"
const formatTanggal = (tgl) => {
  const d = new Date(`${String(tgl).slice(0, 10)}T00:00:00`)
  return Number.isNaN(d.getTime())
    ? String(tgl)
    : d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })
}

const formatSisa = (detik) => {
  if (detik === null || detik === undefined) return '–'
  const m = Math.floor(detik / 60)
  const s = detik % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

const rowKey = (r) => `${r.exam_id}-${r.student_id}`
// Aksi yang bisa dilakukan pengawas pada satu baris (dipakai tombol per baris & aksi massal)
const canReopen = (r) => r.exam_aktif && r.session_status && r.session_status !== 'in_progress' && (r.status !== 'tersuspend' || r.can_manage)
const canOpenLate = (r) => r.exam_aktif && r.berakhir && !r.session_status && (r.status !== 'tersuspend' || r.can_manage)
const canUnsuspend = (r) => r.status === 'tersuspend' && r.can_manage && (!r.berakhir || r.session_status)

// Dialog kecil: pilih berapa menit tambahan (untuk "Tambah waktu" atau "Buka lagi")
function TimeDialog({ target, onClose, onConfirm, busy }) {
  const bulk = target.action === 'bulk_open'
  const susulan = target.action === 'open_late' || (bulk && target.rows.every((r) => !r.session_status))
  const [menit, setMenit] = useState(susulan && target.durasi > 0 ? Math.min(180, target.durasi) : 10)
  const reopen = target.action === 'reopen' || susulan || bulk
  const pilihan = [...new Set([5, 10, 15, 30, ...(susulan && target.durasi > 0 ? [Math.min(180, target.durasi)] : [])])].sort((a, b) => a - b)
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="judul-waktu" className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4" onClick={onClose}>
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          onConfirm(menit)
        }}
        className="flex w-full max-w-md flex-col gap-4 rounded-2xl bg-primary p-6 shadow-xl"
      >
        <h2 id="judul-waktu" className="text-xl font-semibold">{bulk ? `Buka lagi ujian ${target.rows.length} santri` : susulan ? 'Buka ujian susulan' : reopen ? 'Buka lagi ujian' : 'Tambah waktu'}</h2>
        <p className="text-sm text-th-grey">
          {bulk
            ? <>Ujian dibuka untuk <b className="text-ink">{target.rows.length} santri</b>{target.rows.length <= 6 && <> ({target.rows.map((r) => r.nama).join(', ')})</>}. Jawaban dan nilai yang sudah ada (Pilgan, Essai, Praktek) tidak dihapus; santri yang belum ikut mendapat ujian susulan. Waktu mengerjakan baru mulai berjalan saat masing-masing santri masuk ke ujian.{target.rows.some((r) => r.status === 'tersuspend') && ' Akun yang tersuspend juga diaktifkan kembali.'}</>
            : susulan
            ? <><b className="text-ink">{target.row.nama}</b> belum mengerjakan <b className="text-ink">{target.row.mapel}</b>. Ujian dibuka khusus untuknya walau jadwal sudah lewat. Waktu mengerjakan baru mulai berjalan saat santri masuk ke ujian.{target.row.status === 'tersuspend' && ' Akunnya juga diaktifkan kembali.'}</>
            : reopen
            ? <>Ujian <b className="text-ink">{target.row.nama}</b> dibuka lagi. Jawaban dan nilai yang sudah ada (Pilgan, Essai, Praktek) tidak dihapus; hanya jawaban yang diubah santri yang dinilai ulang. Waktu mengerjakan baru mulai berjalan saat santri masuk lagi ke ujian.{target.row.status === 'tersuspend' && ' Akunnya juga diaktifkan kembali.'}</>
            : <>Sisa waktu <b className="text-ink">{target.row.nama}</b> ditambah. Layar santri ikut diperbarui dalam ±30 detik.</>}
        </p>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm text-th-grey">{reopen ? 'Waktu mengerjakan' : 'Tambahan'}</legend>
          <div className="flex flex-wrap gap-2">
            {pilihan.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={menit === m}
                onClick={() => setMenit(m)}
                className={`h-10 min-w-16 cursor-pointer rounded-xl border px-3 text-sm font-medium ${menit === m ? 'border-th-blue-dark bg-th-blue/40 text-th-blue-darker' : 'border-line bg-primary text-th-grey hover:bg-page'}`}
              >
                {m} menit
              </button>
            ))}
            <label className="flex h-10 items-center gap-2 rounded-xl border border-line px-3 text-sm text-th-grey">
              Lainnya
              <input
                type="number"
                min={1}
                max={180}
                value={menit}
                onChange={(e) => setMenit(Math.max(1, Math.min(180, Number(e.target.value) || 1)))}
                className="w-14 bg-transparent text-ink outline-none"
              />
            </label>
          </div>
        </fieldset>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-10 cursor-pointer rounded-xl border border-line px-4 text-sm text-th-grey hover:bg-page">Batal</button>
          <button type="submit" disabled={busy} className="h-10 cursor-pointer rounded-xl border border-th-blue-dark bg-th-blue px-4 text-sm font-semibold text-th-blue-darker hover:brightness-95 disabled:cursor-wait disabled:opacity-50">
            {busy ? 'Memproses...' : bulk ? `Buka lagi ${menit} menit` : susulan ? `Buka ${menit} menit` : reopen ? `Buka lagi ${menit} menit` : `Tambah ${menit} menit`}
          </button>
        </div>
      </form>
    </div>
  )
}

function PantauUjian() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [kelasList, setKelasList] = useState(null)
  const [rawData, setData] = useState(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('semua')
  const [updatedAt, setUpdatedAt] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [notice, setNotice] = useState('')
  const [timeTarget, setTimeTarget] = useState(null) // { row, action: 'add_time' | 'reopen' | 'open_late' }
  const [examFilter, setExamFilter] = useState(null) // id ujian yang dipilih di mode per kelas
  const [selected, setSelected] = useState(() => new Set()) // rowKey santri yang dicentang

  // Dipantau per kelas; ?exam= (tautan dari Daftar Ujian / Dashboard) tetap didukung
  const classId = Number(searchParams.get('kelas')) || null
  const examId = classId ? null : Number(searchParams.get('exam')) || null
  const viewKey = classId ? `k${classId}` : examId ? `e${examId}` : null
  // Data pilihan sebelumnya tidak ditampilkan saat berpindah kelas
  const data = rawData && rawData.key === viewKey ? rawData : null

  const loadKelas = useCallback(() => apiRequest('/exams/monitor.php')
    .then((res) => setKelasList(res.data?.kelas || []))
    .catch(() => setKelasList((cur) => cur || [])), [])

  // Pilih otomatis kelas yang ujiannya sudah dimulai; bila belum ada, kelas pertama
  useEffect(() => {
    if (!classId && !examId && kelasList?.length > 0) {
      const pilih = kelasList.find((k) => k.berlangsung) || kelasList.find((k) => k.sudah_mulai) || kelasList[0]
      setSearchParams({ kelas: String(pilih.id) }, { replace: true })
    }
  }, [classId, examId, kelasList, setSearchParams])

  const load = useCallback(() => {
    loadKelas()
    if (!viewKey) return Promise.resolve()
    const url = classId ? `/exams/monitor.php?class_id=${classId}` : `/exams/monitor.php?exam_id=${examId}`
    return apiRequest(url)
      .then((res) => {
        setData({ ...res.data, key: viewKey })
        setError('')
        setUpdatedAt(new Date())
      })
      .catch((err) => setError(err.message || 'Gagal memuat data pemantauan.'))
  }, [classId, examId, viewKey, loadKelas])

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load()
    }, REFRESH_MS)
    const first = setTimeout(load, 0)
    return () => {
      clearInterval(timer)
      clearTimeout(first)
    }
  }, [load])

  const handleUnsuspend = async (row) => {
    setBusyId(row.user_id)
    try {
      await apiRequest('/users/manage.php', { method: 'PUT', body: { id: row.user_id, action: 'unsuspend_student' } })
      setNotice(`${row.nama} diaktifkan kembali dan bisa login lagi.`)
      setTimeout(() => setNotice(''), 5000)
      await load()
    } catch (err) {
      setNotice(err.message || 'Gagal mengaktifkan santri.')
    } finally {
      setBusyId(null)
    }
  }

  const runBulk = async (items, label, call) => {
    setBusyId('bulk')
    let okCount = 0
    const gagal = []
    for (const r of items) {
      try {
        await call(r)
        okCount++
      } catch (err) {
        gagal.push(`${r.nama}: ${err.message || 'gagal'}`)
      }
    }
    setNotice(`${label} ${okCount} santri.${gagal.length ? ` Gagal ${gagal.length}: ${gagal.join('; ')}` : ''}`)
    setTimeout(() => setNotice(''), gagal.length ? 15000 : 6000)
    setSelected(new Set())
    setBusyId(null)
    await load()
  }

  const handleBulkUnsuspend = async () => {
    const seen = new Set()
    const items = rows.filter((r) => selected.has(rowKey(r)) && canUnsuspend(r) && !seen.has(r.user_id) && seen.add(r.user_id))
    if (!items.length || !window.confirm(`Aktifkan kembali ${items.length} santri? Mereka bisa login lagi.`)) return
    await runBulk(items, 'Diaktifkan kembali:', (r) =>
      apiRequest('/users/manage.php', { method: 'PUT', body: { id: r.user_id, action: 'unsuspend_student' } }))
  }

  const handleTime = async (menit) => {
    if (timeTarget.action === 'bulk_open') {
      const items = timeTarget.rows
      setTimeTarget(null)
      await runBulk(items, 'Ujian dibuka lagi untuk', (r) =>
        apiRequest('/exams/monitor.php', {
          method: 'POST',
          body: { action: r.session_status ? 'reopen' : 'open_late', exam_id: r.exam_id, student_id: r.student_id, menit },
        }))
      return
    }
    const { row, action } = timeTarget
    setBusyId(row.user_id)
    try {
      const res = await apiRequest('/exams/monitor.php', {
        method: 'POST',
        body: { action, exam_id: row.exam_id, student_id: row.student_id, menit },
      })
      setNotice(`${row.nama}: ${res.message}`)
      setTimeout(() => setNotice(''), 6000)
      setTimeTarget(null)
      await load()
    } catch (err) {
      setNotice(err.message || 'Gagal memproses.')
      setTimeTarget(null)
    } finally {
      setBusyId(null)
    }
  }

  // Mode per kelas: satu baris per santri, atau semua santri pada satu ujian bila kartunya dipilih
  const examSelected = classId && examFilter && (data?.ujian || []).some((u) => u.id === examFilter) ? examFilter : null
  const source = useMemo(
    () => (examSelected ? (data?.semua || []).filter((r) => r.exam_id === examSelected) : data?.santri || []),
    [data, examSelected],
  )
  const belumLengkap = (r) => r.status === 'selesai' && r.total_soal > 0 && r.terjawab < r.total_soal

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return source
      .filter((r) => statusFilter === 'semua' || (statusFilter === 'belum_lengkap' ? belumLengkap(r) : r.status === statusFilter))
      .filter((r) => !q || r.nama.toLowerCase().includes(q) || String(r.nis || '').includes(q))
      .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.nama.localeCompare(b.nama))
  }, [source, search, statusFilter])

  const ringkas = useMemo(() => {
    const out = { belum_mulai: 0, mengerjakan: 0, selesai: 0, tersuspend: 0, belum_lengkap: 0 }
    source.forEach((r) => {
      out[r.status] = (out[r.status] || 0) + 1
      if (belumLengkap(r)) out.belum_lengkap++
    })
    return out
  }, [source])
  const total = source.length
  const selectable = rows.filter((r) => canReopen(r) || canOpenLate(r) || canUnsuspend(r))
  const selectedRows = rows.filter((r) => selected.has(rowKey(r)))
  const bulkOpen = selectedRows.filter((r) => canReopen(r) || canOpenLate(r))
  const bulkUnsuspend = selectedRows.filter(canUnsuspend)
  const allSelected = selectable.length > 0 && selectable.every((r) => selected.has(rowKey(r)))
  const toggleRow = (r) => setSelected((cur) => {
    const next = new Set(cur)
    if (next.has(rowKey(r))) next.delete(rowKey(r))
    else next.add(rowKey(r))
    return next
  })
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(selectable.map(rowKey)))
  const ujian = data?.ujian || []
  const multiUjian = ujian.length > 1 && !examSelected
  const options = kelasList || []
  const actionClass = 'inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-line bg-primary px-3 text-xs font-medium text-th-grey hover:bg-page'

  return (
    <>
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-title text-4xl font-bold">Pantau Ujian</h1>
          <p className="mt-1 text-sm text-th-grey">
            Diperbarui otomatis tiap 10 detik{updatedAt && ` · terakhir ${updatedAt.toLocaleTimeString('id-ID')}`}
          </p>
        </div>
        {(options.length > 0 || examId) && (
          <select
            aria-label="Pilih kelas"
            value={classId || ''}
            onChange={(e) => {
              setStatusFilter('semua')
              setExamFilter(null)
              setSelected(new Set())
              setSearchParams({ kelas: e.target.value })
            }}
            className="h-11 min-w-56 cursor-pointer rounded-xl border-[1.2px] border-line bg-primary px-3 text-sm text-ink outline-none focus:border-th-grey"
          >
            {!classId && <option value="">{examId ? 'Pilih kelas…' : 'Pilih kelas'}</option>}
            {options.map((k) => (
              <option key={k.id} value={k.id}>
                Kelas {k.name}{!k.sudah_mulai ? ' (belum mulai)' : k.semua_berakhir ? ' (sudah berakhir)' : ''}
              </option>
            ))}
          </select>
        )}
      </header>

      {kelasList === null && !examId ? (
        <p className="text-sm text-th-grey">Memuat...</p>
      ) : options.length === 0 && !examId ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-6 py-12 text-center text-th-grey">
          <i className="fi fi-rr-screen text-3xl text-th-offgrey" aria-hidden="true" />
          <p className="text-lg font-medium">Tidak ada ujian yang sedang berlangsung</p>
          <p className="text-sm">Ujian yang sudah diaktivasi akan muncul di sini, termasuk yang berakhir dalam 7 hari terakhir.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {data && (
            ujian.length === 0 ? (
              <p className="text-sm text-th-grey">Tidak ada ujian yang berlangsung untuk kelas ini.</p>
            ) : (
              <div className="flex flex-col gap-2">
              {classId && ujian.length > 1 && (
                <p className="text-sm text-th-grey">
                  {examSelected
                    ? <>Menampilkan semua santri pada ujian terpilih. <button type="button" onClick={() => { setExamFilter(null); setStatusFilter('semua') }} className="cursor-pointer font-medium text-th-blue-darker underline">Tampilkan semua ujian</button></>
                    : 'Klik kartu ujian untuk melihat semua santri pada ujian itu, termasuk yang belum ikut atau jawabannya belum lengkap.'}
                </p>
              )}
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Ujian kelas ini">
                {[...ujian].sort(compareJadwal).map((u) => {
                  const st = u.berakhir ? UJIAN_STATUS.berakhir : u.belum_mulai ? UJIAN_STATUS.belum_mulai : UJIAN_STATUS.berlangsung
                  const clickable = classId && ujian.length > 1
                  const active = examSelected === u.id
                  return (
                    <li
                      key={u.id}
                      {...(clickable ? {
                        role: 'button',
                        tabIndex: 0,
                        'aria-pressed': active,
                        onClick: () => { setExamFilter(active ? null : u.id); setStatusFilter('semua'); setSelected(new Set()) },
                        onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExamFilter(active ? null : u.id); setStatusFilter('semua'); setSelected(new Set()) } },
                      } : {})}
                      className={`flex flex-col gap-3 rounded-2xl border bg-primary p-4 ${clickable ? 'cursor-pointer hover:bg-page' : ''} ${active ? 'border-th-blue-dark ring-2 ring-th-blue' : 'border-line'}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{u.mapel || u.judul}</p>
                          {u.tipe && <p className="text-xs text-th-grey">{u.tipe}</p>}
                        </div>
                        <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${st.cls}`}>{st.label}</span>
                      </div>
                      <div className="flex flex-col gap-1.5 text-sm text-th-grey">
                        {u.tanggal && (
                          <span className="flex items-center gap-2">
                            <i className="fi fi-rr-calendar-clock flex text-th-offgrey" aria-hidden="true" />
                            {formatTanggal(u.tanggal)}
                          </span>
                        )}
                        {u.jam_mulai && (
                          <span className="flex items-center gap-2">
                            <i className="fi fi-rr-clock flex text-th-offgrey" aria-hidden="true" />
                            {String(u.jam_mulai).slice(0, 5)} – {String(u.jam_selesai).slice(0, 5)}
                          </span>
                        )}
                        <span className="flex items-center gap-2">
                          <i className="fi fi-rr-document flex text-th-offgrey" aria-hidden="true" />
                          {u.total_soal} soal · {u.durasi} menit
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
              </div>
            )
          )}

          <div className="flex flex-wrap gap-2" role="group" aria-label="Saring status santri">
            {[
              { key: 'semua', label: 'Semua', count: total },
              ...ORDER.map((k) => ({ key: k, label: STATUS[k].label, count: ringkas[k] || 0, icon: STATUS[k].icon })),
              { key: 'belum_lengkap', label: 'Belum lengkap', count: ringkas.belum_lengkap || 0, icon: 'fi-rr-list-check' },
            ].map((c) => {
              const active = statusFilter === c.key
              return (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => { setStatusFilter(c.key); setSelected(new Set()) }}
                  className={`flex h-14 min-w-36 cursor-pointer items-center justify-between gap-3 rounded-2xl border px-4 text-left transition-colors ${active ? 'border-th-blue-dark bg-th-blue/30' : 'border-line bg-primary hover:bg-page'}`}
                >
                  <span className="flex items-center gap-2 text-sm text-th-grey">
                    {c.icon && <i className={`fi ${c.icon}`} aria-hidden="true" />}
                    {c.label}
                  </span>
                  <span className="text-2xl font-semibold text-ink">{c.count}</span>
                </button>
              )
            })}
          </div>

          <SearchBar
            placeholder="Cari nama atau NIS..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 w-full"
          />

          {notice && <p role="status" className="rounded-lg bg-th-green/25 px-3 py-2 text-sm text-ink">{notice}</p>}
          {error && <p role="alert" className="rounded-lg bg-th-rose/20 px-3 py-2 text-sm text-th-rose-darker">{error}</p>}

          {selectedRows.length > 0 && (
            <div className="sticky top-2 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-th-blue-dark bg-th-blue/20 px-4 py-3 text-sm">
              <span className="font-medium text-ink">{selectedRows.length} santri dipilih</span>
              {bulkOpen.length > 0 && (
                <button
                  type="button"
                  disabled={busyId === 'bulk'}
                  onClick={() => setTimeTarget({
                    action: 'bulk_open',
                    rows: bulkOpen,
                    row: bulkOpen[0],
                    // Semua belum ikut ujian yang sama: jatah awal = durasi ujian itu
                    durasi: new Set(bulkOpen.map((r) => r.exam_id)).size === 1 && bulkOpen.every((r) => !r.session_status)
                      ? ujian.find((u) => u.id === bulkOpen[0].exam_id)?.durasi || 0
                      : 0,
                  })}
                  className={actionClass}
                >
                  <i className="fi fi-rr-rotate-right" aria-hidden="true" /> Buka lagi ({bulkOpen.length})
                </button>
              )}
              {bulkUnsuspend.length > 0 && (
                <button
                  type="button"
                  disabled={busyId === 'bulk'}
                  onClick={handleBulkUnsuspend}
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-th-green-dark bg-th-green/40 px-3 text-xs font-semibold text-ink hover:brightness-95 disabled:cursor-wait disabled:opacity-50"
                >
                  <i className="fi fi-rr-unlock" aria-hidden="true" /> Aktifkan lagi ({bulkUnsuspend.length})
                </button>
              )}
              {busyId === 'bulk' && <span className="text-th-grey">Memproses...</span>}
              <button type="button" onClick={() => setSelected(new Set())} className="ml-auto cursor-pointer text-xs text-th-grey underline">Batal pilih</button>
            </div>
          )}

          {!data ? (
            <p className="text-sm text-th-grey">Memuat data santri...</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-line bg-primary">
              <table className="w-full text-sm">
                <thead className="bg-page text-left text-th-grey">
                  <tr>
                    <th scope="col" className="w-10 py-3 pl-4">
                      <input
                        type="checkbox"
                        aria-label="Pilih semua santri yang bisa diproses"
                        checked={allSelected}
                        disabled={selectable.length === 0}
                        onChange={toggleAll}
                        className="h-4 w-4 cursor-pointer accent-th-blue-dark disabled:cursor-default"
                      />
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">Santri</th>
                    {multiUjian && <th scope="col" className="px-4 py-3 font-medium">Ujian</th>}
                    <th scope="col" className="px-4 py-3 font-medium">Status</th>
                    <th scope="col" className="px-4 py-3 font-medium">Terjawab</th>
                    <th scope="col" className="px-4 py-3 font-medium">Sisa waktu</th>
                    <th scope="col" className="px-4 py-3 font-medium">Pelanggaran</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 && (
                    <tr><td colSpan={multiUjian ? 8 : 7} className="px-4 py-8 text-center text-th-grey">Tidak ada santri yang cocok.</td></tr>
                  )}
                  {rows.map((r) => {
                    const st = r.status === 'belum_mulai' && r.berakhir
                      ? { ...STATUS.belum_mulai, label: 'Tidak mengikuti' }
                      : STATUS[r.status]
                    const totalSoal = r.total_soal || 0
                    const examAktif = r.exam_aktif
                    const persen = totalSoal > 0 ? Math.min(100, Math.round((r.terjawab / totalSoal) * 100)) : 0
                    return (
                      <tr key={`${r.exam_id}-${r.student_id}`} className="border-t border-line align-middle">
                        <td className="py-3 pl-4">
                          {(canReopen(r) || canOpenLate(r) || canUnsuspend(r)) && (
                            <input
                              type="checkbox"
                              aria-label={`Pilih ${r.nama}`}
                              checked={selected.has(rowKey(r))}
                              onChange={() => toggleRow(r)}
                              className="h-4 w-4 cursor-pointer accent-th-blue-dark"
                            />
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium">{r.nama}</p>
                          <p className="text-xs text-th-grey">{[r.nis && `NIS ${r.nis}`, r.kelas && `Kelas ${r.kelas}`].filter(Boolean).join(' · ')}</p>
                        </td>
                        {multiUjian && (
                          <td className="px-4 py-3 text-th-grey">
                            {r.mapel}
                            {r.belum_ujian?.length > 0 && <p className="text-xs text-th-offgrey">Belum: {r.belum_ujian.join(', ')}</p>}
                          </td>
                        )}
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs ${st.cls}`}>
                            <i className={`fi ${st.icon} text-[10px]`} aria-hidden="true" />
                            {st.label}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {r.status === 'belum_mulai' ? (
                            <span className="text-th-offgrey">–</span>
                          ) : (
                            <span className="flex items-center gap-2">
                              <span className="h-2 w-24 overflow-hidden rounded-full bg-page" aria-hidden="true">
                                <span className="block h-full rounded-full bg-th-blue-dark" style={{ width: `${persen}%` }} />
                              </span>
                              <span className="tabular-nums">{r.terjawab}/{totalSoal}</span>
                              {belumLengkap(r) && <span className="text-xs text-th-rose-darker">belum lengkap</span>}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          {r.status === 'mengerjakan' ? formatSisa(r.sisa_detik) : '–'}
                          {r.menunggu_masuk && (
                            <span className="ml-2 text-xs text-th-grey">mulai saat santri masuk</span>
                          )}
                          {r.status === 'mengerjakan' && !r.menunggu_masuk && r.tambahan_menit > 0 && (
                            <span className="ml-2 text-xs text-th-grey">+{r.tambahan_menit} mnt</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {r.pelanggaran > 0 ? (
                            <span title={r.pelanggaran_terakhir || ''} className="inline-flex items-center gap-1 text-th-rose-darker">
                              <i className="fi fi-rr-shield-exclamation text-xs" aria-hidden="true" />
                              {r.pelanggaran}
                              {r.pelanggaran_terakhir && <span className="ml-1 max-w-56 truncate text-xs text-th-grey">{r.pelanggaran_terakhir}</span>}
                            </span>
                          ) : (
                            <span className="text-th-offgrey">0</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center justify-end gap-2">
                          {examAktif && r.status === 'mengerjakan' && (
                            <button type="button" onClick={() => setTimeTarget({ row: r, action: 'add_time' })} className={actionClass}>
                              <i className="fi fi-rr-alarm-plus" aria-hidden="true" /> Waktu
                            </button>
                          )}
                          {canReopen(r) && (
                            <button type="button" onClick={() => setTimeTarget({ row: r, action: 'reopen' })} className={actionClass}>
                              <i className="fi fi-rr-rotate-right" aria-hidden="true" /> Buka lagi
                            </button>
                          )}
                          {canOpenLate(r) && (
                            <button
                              type="button"
                              onClick={() => setTimeTarget({ row: r, action: 'open_late', durasi: ujian.find((u) => u.id === r.exam_id)?.durasi || 0 })}
                              className={actionClass}
                            >
                              <i className="fi fi-rr-unlock" aria-hidden="true" /> Buka ujian
                            </button>
                          )}
                          {canUnsuspend(r) && (
                            <button
                              type="button"
                              disabled={busyId === r.user_id}
                              onClick={() => handleUnsuspend(r)}
                              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-th-green-dark bg-th-green/40 px-3 text-xs font-semibold text-ink hover:brightness-95 disabled:cursor-wait disabled:opacity-50"
                            >
                              <i className="fi fi-rr-unlock" aria-hidden="true" />
                              {busyId === r.user_id ? 'Memproses...' : 'Aktifkan lagi'}
                            </button>
                          )}
                          {r.status === 'tersuspend' && !r.can_manage && (
                            <span className="text-xs text-th-grey">Hubungi admin</span>
                          )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {timeTarget && (
        <TimeDialog
          target={timeTarget}
          busy={busyId === timeTarget.row.user_id || busyId === 'bulk'}
          onClose={() => setTimeTarget(null)}
          onConfirm={handleTime}
        />
      )}
    </>
  )
}

export default PantauUjian

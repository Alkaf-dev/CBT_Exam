import { useCallback, useEffect, useState } from 'react'
import { SearchBar } from '../../components/atom/SearchBar'
import { apiRequest } from '../../api/client'

// Kode pelanggaran dari pengawas ujian → bahasa sehari-hari
const JENIS = [
  [['EXIT_FULLSCREEN'], 'Keluar dari layar penuh'],
  [['NOT_FULLSCREEN'], 'Tidak dalam layar penuh'],
  [['SCREEN_OFF_LIKELY'], 'Kemungkinan layar mati otomatis'],
  [['TAB_SWITCH'], 'Pindah aplikasi / tab'],
  [['ALWAYS_ACTIVE_BYPASS', 'BACKGROUND_THROTTLE'], 'Ujian dibiarkan di latar belakang'],
  [['SPLIT_SCREEN'], 'Layar dibagi dua (split screen)'],
  [['DEVTOOLS_OPEN', 'SHORTCUT_DEVTOOLS'], 'Membuka alat pengembang (DevTools)'],
  [['SHORTCUT_WIN'], 'Menekan tombol Windows'],
  [['SHORTCUT_ALT'], 'Menekan tombol Alt (pindah aplikasi)'],
  [['SCREENSHOT'], 'Mencoba mengambil screenshot'],
  [['FORBIDDEN_CALCULATOR_KEY'], 'Menekan tombol terlarang'],
  [['MOUSE_NAV_BUTTON', 'BROWSER_HISTORY_NAV'], 'Mencoba kembali ke halaman sebelumnya'],
  [['TAMPER', 'PROTO_HIDDEN_TAMPER', 'DOC_OVERRIDE', 'WIN_LOCK', 'SCRIPT', 'FLOATING_DOM', 'HTML_INJECT', 'CSS_FORCE_SELECT'], 'Ekstensi / aplikasi bantuan terdeteksi'],
]

function labelPelanggaran(code) {
  const c = String(code || '').toUpperCase()
  const found = JENIS.find(([codes]) => codes.some((k) => c === k || c.startsWith(`${k}_`)))
  return found ? found[1] : c || 'Tidak diketahui'
}

// Keterangan teknis sering diawali kode ("DEVTOOLS_OPEN: ..."), kodenya tidak perlu ditampilkan lagi
const bersihkanKeterangan = (text) => String(text || '').replace(/^[A-Z][A-Z_]+:\s*/, '')

function formatDate(value) {
  const d = new Date(String(value).replace(' ', 'T'))
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('id-ID', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const KOLOM = 'grid-cols-[150px_minmax(170px,1fr)_minmax(170px,1fr)_minmax(240px,1.6fr)_110px]'

function RiwayatPelanggaran() {
  const [rows, setRows] = useState([])
  const [opsi, setOpsi] = useState({ ujian: [], kelas: [] })
  const [meta, setMeta] = useState({ page: 1, total: 0, total_pages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState({ q: '', exam_id: '', class_id: '', status: '', from: '', to: '', page: 1 })

  const load = useCallback(async (f) => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v !== null))
      const res = await apiRequest(`/admin/violations.php?${params}`)
      setRows(res.data?.rows || [])
      setOpsi({ ujian: res.data?.ujian || [], kelas: res.data?.kelas || [] })
      setMeta({ page: res.data?.page || 1, total: res.data?.total || 0, total_pages: res.data?.total_pages || 1 })
    } catch (err) {
      setError(err.message || 'Gagal memuat riwayat pelanggaran.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // Tunda pencarian teks sedikit agar tidak memanggil API setiap ketikan
    const t = setTimeout(() => load(filters), filters.q ? 350 : 0)
    return () => clearTimeout(t)
  }, [filters, load])

  const update = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }))
  const adaSaringan = filters.q || filters.exam_id || filters.class_id || filters.status || filters.from || filters.to
  const selectClass = 'h-10 rounded-lg border border-line bg-primary px-3 text-sm text-th-grey outline-none'

  return (
    <>
      <header className="flex flex-col gap-4">
        <div>
          <h1 className="text-3xl font-bold font-title md:text-4xl">Riwayat Pelanggaran</h1>
          <p className="text-sm text-th-grey">
            Semua pelanggaran santri saat ujian, terbaru di atas. Catatan tetap tersimpan walaupun ujiannya sudah di-Reset.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchBar placeholder="Cari nama, username, atau NIS santri..." value={filters.q} onChange={(e) => update({ q: e.target.value })} className="h-10 w-full flex-1 min-w-[220px]" />
          <select aria-label="Ujian" value={filters.exam_id} onChange={(e) => update({ exam_id: e.target.value })} className={`${selectClass} w-56`}>
            <option value="">Semua ujian</option>
            {opsi.ujian.map((u) => (
              <option key={u.id} value={u.id}>{u.judul}{u.mapel ? ` — ${u.mapel}` : ''}</option>
            ))}
          </select>
          <select aria-label="Kelas" value={filters.class_id} onChange={(e) => update({ class_id: e.target.value })} className={`${selectClass} w-36`}>
            <option value="">Semua kelas</option>
            {opsi.kelas.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
          <select aria-label="Status" value={filters.status} onChange={(e) => update({ status: e.target.value })} className={`${selectClass} w-44`}>
            <option value="">Semua status</option>
            <option value="aktif">Belum direset</option>
            <option value="direset">Sudah direset</option>
          </select>
          <label className="flex items-center gap-1 text-xs text-th-grey">
            Dari
            <input type="date" value={filters.from} onChange={(e) => update({ from: e.target.value })} className="h-10 rounded-lg border border-line bg-primary px-2 text-sm" />
          </label>
          <label className="flex items-center gap-1 text-xs text-th-grey">
            s.d.
            <input type="date" value={filters.to} onChange={(e) => update({ to: e.target.value })} className="h-10 rounded-lg border border-line bg-primary px-2 text-sm" />
          </label>
          {adaSaringan && (
            <button type="button" onClick={() => setFilters({ q: '', exam_id: '', class_id: '', status: '', from: '', to: '', page: 1 })} className="h-10 cursor-pointer rounded-lg px-3 text-xs text-th-grey underline">
              Hapus saringan
            </button>
          )}
        </div>
      </header>

      {error && <p role="alert" className="rounded-lg bg-th-rose/20 px-3 py-2 text-xs text-th-rose-darker">{error}</p>}

      <section aria-label="Daftar pelanggaran" className="overflow-x-auto">
        <div className="min-w-[900px] overflow-hidden rounded-2xl">
          <div className={`grid ${KOLOM} gap-4 bg-th-rose/20 p-4 text-sm text-th-rose-darker`}>
            <span>Waktu</span>
            <span>Santri</span>
            <span>Ujian</span>
            <span>Pelanggaran</span>
            <span>Status</span>
          </div>
          {loading ? (
            <p className="bg-primary py-8 text-center text-sm text-th-grey">Memuat riwayat pelanggaran...</p>
          ) : rows.length === 0 ? (
            <p className="bg-primary py-8 text-center text-sm text-th-grey">
              {adaSaringan ? 'Tidak ada pelanggaran yang cocok dengan saringan.' : 'Belum ada catatan pelanggaran.'}
            </p>
          ) : rows.map((r) => {
            const keterangan = bersihkanKeterangan(r.description)
            return (
              <div key={r.id} className={`grid ${KOLOM} items-center gap-4 border-t border-line bg-primary p-4 text-sm`}>
                <span className="text-xs text-th-grey">{formatDate(r.created_at)}</span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{r.nama || 'Santri sudah dihapus'}</span>
                  <span className="block truncate text-xs text-th-grey">
                    {[r.kelas, r.nis ? `NIS ${r.nis}` : null].filter(Boolean).join(' · ') || '-'}
                  </span>
                </span>
                <span className="min-w-0">
                  <span className="block truncate">{r.ujian || '-'}{r.ujian_dihapus ? ' (dihapus)' : ''}</span>
                  {r.mapel && <span className="block truncate text-xs text-th-grey">{r.mapel}</span>}
                </span>
                <span className="min-w-0">
                  <span className="block font-medium text-th-rose-darker">{labelPelanggaran(r.violation_type)}</span>
                  {keterangan && <span className="block text-xs text-th-grey">{keterangan}</span>}
                </span>
                <span>
                  {r.sudah_direset ? (
                    <span className="w-fit whitespace-nowrap rounded-full bg-th-offgrey/40 px-2.5 py-1 text-xs text-th-grey">Sudah direset</span>
                  ) : (
                    <span className="w-fit whitespace-nowrap rounded-full bg-th-rose/25 px-2.5 py-1 text-xs font-medium text-th-rose-darker">Belum direset</span>
                  )}
                </span>
              </div>
            )
          })}
        </div>
      </section>

      <nav aria-label="Halaman riwayat pelanggaran" className="flex items-center justify-between pb-40 text-xs text-th-grey">
        <span>{meta.total} pelanggaran</span>
        <div className="flex items-center gap-1">
          <button type="button" disabled={meta.page <= 1} onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))} className="cursor-pointer rounded-lg border border-line bg-primary px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40">Sebelumnya</button>
          <span className="px-2">Hal. {meta.page} / {meta.total_pages}</span>
          <button type="button" disabled={meta.page >= meta.total_pages} onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))} className="cursor-pointer rounded-lg border border-line bg-primary px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40">Berikutnya</button>
        </div>
      </nav>
    </>
  )
}

export default RiwayatPelanggaran

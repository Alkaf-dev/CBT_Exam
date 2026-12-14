import { useCallback, useEffect, useState } from 'react'
import { SearchBar } from '../../components/atom/SearchBar'
import { useCBTStore } from '../../data/store/useCBTStore'
import { apiRequest } from '../../api/client'

const ACTION_GROUPS = [
  { value: '', label: 'Semua aktivitas' },
  { value: 'login', label: 'Login' },
  { value: 'user_', label: 'Perubahan user' },
  { value: 'role_', label: 'Ganti role aktif' },
  { value: 'password', label: 'Password' },
  { value: 'exam_', label: 'Ujian' },
  { value: 'question', label: 'Soal' },
  { value: 'grade_', label: 'Koreksi nilai' },
  { value: 'master_', label: 'Data master' },
]

const ACTION_STYLE = {
  login: 'bg-th-blue/30 text-th-blue-darker',
  role: 'bg-th-purple/30 text-ink',
  user: 'bg-th-purple/30 text-ink',
  password: 'bg-th-yellow/40 text-ink',
  exam: 'bg-th-green/30 text-ink',
  question: 'bg-th-green/30 text-ink',
  questions: 'bg-th-green/30 text-ink',
  grade: 'bg-th-rose/25 text-th-rose-darker',
  master: 'bg-th-offgrey/50 text-ink',
}

const ACTION_LABEL = {
  login: 'Login',
  user_create: 'Tambah user',
  user_update: 'Ubah user',
  user_delete: 'Hapus user',
  user_bulk_delete: 'Hapus massal',
  user_bulk_status: 'Status massal',
  user_status: 'Status user',
  user_role_change: 'Ubah role',
  role_switch: 'Ganti role aktif',
  user_unsuspend: 'Aktifkan santri',
  user_import: 'Impor santri',
  user_require_password_change: 'Wajib ganti password',
  password_change: 'Ganti password',
  password_reset: 'Reset password',
  password_reset_request: 'Minta reset',
  password_reset_dismiss: 'Abaikan reset',
  exam_create: 'Buat ujian',
  exam_update: 'Ubah ujian',
  exam_delete: 'Hapus ujian',
  questions_save: 'Simpan soal',
  questions_points: 'Ubah poin soal',
  question_delete: 'Hapus soal',
  grade_update: 'Koreksi nilai',
  master_change: 'Data master',
}

function formatDate(value) {
  const d = new Date(String(value).replace(' ', 'T'))
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function AuditLog() {
  const isSuperAdmin = useCBTStore((state) => state.userData?.role === 'super_admin')
  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState({ page: 1, total: 0, total_pages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState({ q: '', action: '', from: '', to: '', page: 1 })

  const load = useCallback(async (f) => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v !== null))
      const res = await apiRequest(`/audit/list.php?${params}`)
      setRows(res.data?.rows || [])
      setMeta({ page: res.data?.page || 1, total: res.data?.total || 0, total_pages: res.data?.total_pages || 1 })
    } catch (err) {
      setError(err.message || 'Gagal memuat log aktivitas.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isSuperAdmin) return
    // Tunda pencarian teks sedikit agar tidak memanggil API setiap ketikan
    const t = setTimeout(() => load(filters), filters.q ? 350 : 0)
    return () => clearTimeout(t)
  }, [filters, load, isSuperAdmin])

  const update = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }))

  if (!isSuperAdmin) {
    return <p className="py-8 text-center text-sm text-th-grey">Halaman ini khusus Super Admin.</p>
  }

  return (
    <>
      <header className="flex flex-col gap-4">
        <div>
          <h1 className="text-3xl font-bold font-title md:text-4xl">Log Aktivitas</h1>
          <p className="text-sm text-th-grey">Catatan siapa melakukan apa: login admin/guru, perubahan user, ujian, soal, nilai, dan data master.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchBar placeholder="Cari deskripsi atau nama pelaku..." value={filters.q} onChange={(e) => update({ q: e.target.value })} className="h-10 w-full flex-1" />
          <select aria-label="Jenis aktivitas" value={filters.action} onChange={(e) => update({ action: e.target.value })} className="h-10 w-44 rounded-lg border border-line bg-primary px-3 text-sm text-th-grey outline-none">
            {ACTION_GROUPS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </select>
          <label className="flex items-center gap-1 text-xs text-th-grey">
            Dari
            <input type="date" value={filters.from} onChange={(e) => update({ from: e.target.value })} className="h-10 rounded-lg border border-line bg-primary px-2 text-sm" />
          </label>
          <label className="flex items-center gap-1 text-xs text-th-grey">
            s.d.
            <input type="date" value={filters.to} onChange={(e) => update({ to: e.target.value })} className="h-10 rounded-lg border border-line bg-primary px-2 text-sm" />
          </label>
        </div>
      </header>

      {error && <p role="alert" className="rounded-lg bg-th-rose/20 px-3 py-2 text-xs text-th-rose-darker">{error}</p>}

      <section aria-label="Daftar aktivitas" className="overflow-x-auto">
        <div className="min-w-[760px] overflow-hidden rounded-2xl">
          <div className="grid grid-cols-[170px_140px_minmax(160px,1fr)_minmax(260px,2fr)] gap-4 bg-th-offgrey/20 p-4 text-sm text-th-grey">
            <span>Waktu</span>
            <span>Aktivitas</span>
            <span>Pelaku</span>
            <span>Keterangan</span>
          </div>
          {loading ? (
            <p className="bg-primary py-8 text-center text-sm text-th-grey">Memuat log...</p>
          ) : rows.length === 0 ? (
            <p className="bg-primary py-8 text-center text-sm text-th-grey">Belum ada aktivitas yang cocok.</p>
          ) : rows.map((r) => {
            const group = r.action.split('_')[0]
            return (
              <div key={r.id} className="grid grid-cols-[170px_140px_minmax(160px,1fr)_minmax(260px,2fr)] items-center gap-4 border-t border-line bg-primary p-4 text-sm">
                <span className="text-xs text-th-grey">{formatDate(r.created_at)}</span>
                <span className={`w-fit whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${ACTION_STYLE[group] || 'bg-page text-th-grey'}`}>
                  {ACTION_LABEL[r.action] || r.action}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{r.actor?.nama || 'Sistem / tamu'}</span>
                  {r.actor && <span className="block truncate text-xs text-th-grey">@{r.actor.username} · {r.ip || '-'}</span>}
                </span>
                <span className="text-xs text-ink">{r.description}</span>
              </div>
            )
          })}
        </div>
      </section>

      <nav aria-label="Halaman log" className="flex items-center justify-between pb-40 text-xs text-th-grey">
        <span>{meta.total} aktivitas</span>
        <div className="flex items-center gap-1">
          <button type="button" disabled={meta.page <= 1} onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))} className="cursor-pointer rounded-lg border border-line bg-primary px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40">Sebelumnya</button>
          <span className="px-2">Hal. {meta.page} / {meta.total_pages}</span>
          <button type="button" disabled={meta.page >= meta.total_pages} onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))} className="cursor-pointer rounded-lg border border-line bg-primary px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40">Berikutnya</button>
        </div>
      </nav>
    </>
  )
}

export default AuditLog

import { useEffect, useState } from 'react'
import { ButtonUni } from '../../components/atom/Button'
import { useCBTStore } from '../../data/store/useCBTStore'
import { apiRequest } from '../../api/client'
import { isManagerRole } from '../../data/roles'

const inputClass = 'h-10 rounded-lg border border-line bg-primary px-3 text-xs'

// Definisi tiap jenis data master: kolom tabel & field form
const SECTIONS = [
  {
    type: 'subject',
    title: 'Mata Pelajaran',
    key: 'subjects',
    empty: { kode: '', name: '' },
    columns: [
      { label: 'Kode', render: (r) => r.kode },
      { label: 'Nama', render: (r) => r.name },
    ],
    fields: [
      { name: 'kode', placeholder: 'Kode (mis. MTK)', required: true },
      { name: 'name', placeholder: 'Nama mata pelajaran', required: true },
    ],
  },
  {
    type: 'class',
    title: 'Kelas',
    key: 'classes',
    empty: { tingkat: '', name: '' },
    columns: [
      { label: 'Tingkat', render: (r) => r.tingkat },
      { label: 'Nama', render: (r) => r.name },
    ],
    fields: [
      { name: 'tingkat', placeholder: 'Tingkat (mis. 10)', required: true },
      { name: 'name', placeholder: 'Nama kelas (mis. X-A)', required: true },
    ],
  },
  {
    type: 'academic_year',
    title: 'Tahun Ajaran',
    key: 'academic_years',
    empty: { name: '', is_active: false },
    columns: [
      { label: 'Tahun Ajaran', render: (r) => r.name },
      { label: 'Status', render: (r) => (Number(r.is_active) ? 'Aktif' : '-') },
    ],
    fields: [
      { name: 'name', placeholder: 'Tahun ajaran (mis. 2026/2027)', required: true },
      { name: 'is_active', type: 'checkbox', label: 'Jadikan tahun ajaran aktif' },
    ],
  },
  {
    type: 'semester',
    title: 'Semester',
    key: 'semesters',
    empty: { academic_year_id: '', name: 'Ganjil', is_active: false },
    columns: [
      { label: 'Tahun Ajaran', render: (r, master) => master.academic_years.find((y) => Number(y.id) === Number(r.academic_year_id))?.name || '-' },
      { label: 'Semester', render: (r) => r.name },
      { label: 'Status', render: (r) => (Number(r.is_active) ? 'Aktif' : '-') },
    ],
    fields: [
      { name: 'academic_year_id', type: 'year', required: true },
      { name: 'name', type: 'select', options: ['Ganjil', 'Genap'] },
      { name: 'is_active', type: 'checkbox', label: 'Jadikan semester aktif' },
    ],
  },
]

const emptyMaster = { subjects: [], classes: [], academic_years: [], semesters: [] }

function MasterForm({ section, value, master, saving, onChange, onCancel, onSubmit }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel() }}>
      <form onSubmit={onSubmit} className="flex w-full max-w-md flex-col gap-3 rounded-2xl border border-line bg-primary p-5">
        <h2 className="text-lg font-bold">{value.id ? 'Edit' : 'Tambah'} {section.title}</h2>
        {section.fields.map((f) => {
          if (f.type === 'checkbox') {
            return (
              <label key={f.name} className="flex items-center gap-2 text-xs text-th-grey">
                <input type="checkbox" checked={Boolean(Number(value[f.name]))} onChange={(e) => onChange({ ...value, [f.name]: e.target.checked })} />
                {f.label}
              </label>
            )
          }
          if (f.type === 'select') {
            return (
              <select key={f.name} aria-label={f.name} value={value[f.name]} onChange={(e) => onChange({ ...value, [f.name]: e.target.value })} className={inputClass}>
                {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            )
          }
          if (f.type === 'year') {
            return (
              <select key={f.name} aria-label="Tahun ajaran" required value={value[f.name]} onChange={(e) => onChange({ ...value, [f.name]: e.target.value })} className={inputClass}>
                <option value="">Pilih tahun ajaran</option>
                {master.academic_years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
              </select>
            )
          }
          return (
            <input key={f.name} type="text" placeholder={f.placeholder} required={f.required} value={value[f.name] ?? ''} onChange={(e) => onChange({ ...value, [f.name]: e.target.value })} className={inputClass} />
          )
        })}
        <div className="mt-2 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-lg border border-line px-4 py-2 text-xs">Batal</button>
          <ButtonUni type="submit" disabled={saving} className="rounded-lg bg-th-grey px-4 py-2 text-xs text-primary">{saving ? 'Menyimpan...' : 'Simpan'}</ButtonUni>
        </div>
      </form>
    </div>
  )
}

function DataMaster() {
  const currentUser = useCBTStore((state) => state.userData)
  // Super Admin & Admin = pengelola
  const isSuperAdmin = isManagerRole(currentUser?.role)

  const [master, setMaster] = useState(emptyMaster)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null) // { section, value }
  const [saving, setSaving] = useState(false)

  const fetchMaster = async () => {
    try {
      const res = await apiRequest('/academic/master.php')
      setMaster({ ...emptyMaster, ...(res.data || {}) })
    } catch (err) {
      setError(err.message || 'Gagal memuat data master.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const init = async () => {
      await fetchMaster()
    }
    init()
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    const { section, value } = editing
    setSaving(true)
    setError('')
    try {
      await apiRequest('/academic/master.php', {
        method: value.id ? 'PUT' : 'POST',
        body: { ...value, type: section.type, is_active: value.is_active ? 1 : 0 },
      })
      setEditing(null)
      await fetchMaster()
    } catch (err) {
      setError(err.message || 'Gagal menyimpan data.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (section, row) => {
    if (!window.confirm(`Hapus ${section.title.toLowerCase()} "${row.name}"?`)) return
    setError('')
    try {
      await apiRequest('/academic/master.php', { method: 'DELETE', body: { type: section.type, id: row.id } })
      await fetchMaster()
    } catch (err) {
      setError(err.message || 'Gagal menghapus data.')
    }
  }

  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="shrink-0 text-3xl font-bold font-title md:text-4xl">Data Master</h1>
        <p className="text-sm text-th-grey">Kelola mata pelajaran, kelas, tahun ajaran, dan semester.</p>
      </header>

      {error && <p role="alert" className="rounded-lg bg-th-rose/20 px-3 py-2 text-xs text-th-rose-darker">{error}</p>}

      {loading ? (
        <p className="py-8 text-center text-sm text-th-grey">Memuat data master...</p>
      ) : (
        <div className="grid grid-cols-1 gap-6 pb-40 xl:grid-cols-2">
          {SECTIONS.map((section) => {
            const rows = master[section.key] || []
            return (
              <section key={section.type} aria-label={section.title} className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold">{section.title}</h2>
                  {isSuperAdmin && (
                    <ButtonUni type="button" onClick={() => setEditing({ section, value: { ...section.empty } })} className="h-9 rounded-lg bg-th-grey px-3 text-xs text-primary">
                      + Tambah
                    </ButtonUni>
                  )}
                </div>
                <div className="overflow-hidden rounded-2xl">
                  <div className="grid items-center gap-4 bg-th-offgrey/20 p-3 text-xs text-th-grey" style={{ gridTemplateColumns: `repeat(${section.columns.length}, minmax(0,1fr)) 90px` }}>
                    {section.columns.map((c) => <span key={c.label}>{c.label}</span>)}
                    <span className="text-right">Aksi</span>
                  </div>
                  {rows.length === 0 ? (
                    <p className="bg-primary py-6 text-center text-xs text-th-grey">Belum ada data.</p>
                  ) : rows.map((row) => (
                    <div key={row.id} className="grid items-center gap-4 border-t border-line bg-primary p-3 text-sm" style={{ gridTemplateColumns: `repeat(${section.columns.length}, minmax(0,1fr)) 90px` }}>
                      {section.columns.map((c) => <span key={c.label} className="truncate">{c.render(row, master)}</span>)}
                      <div className="flex justify-end gap-1.5">
                        {isSuperAdmin ? (
                          <>
                            <button type="button" title="Edit" aria-label={`Edit ${row.name}`} onClick={() => setEditing({ section, value: { ...section.empty, ...row } })} className="cursor-pointer rounded-lg border border-line p-2 text-th-grey hover:bg-page">
                              <i className="fi fi-rr-edit" aria-hidden="true" />
                            </button>
                            <button type="button" title="Hapus" aria-label={`Hapus ${row.name}`} onClick={() => handleDelete(section, row)} className="cursor-pointer rounded-lg border border-line p-2 text-th-rose-darker hover:bg-page">
                              <i className="fi fi-rr-trash" aria-hidden="true" />
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-th-grey">-</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}

      {editing && (
        <MasterForm
          section={editing.section}
          value={editing.value}
          master={master}
          saving={saving}
          onChange={(value) => setEditing({ ...editing, value })}
          onCancel={() => setEditing(null)}
          onSubmit={handleSubmit}
        />
      )}
    </>
  )
}

export default DataMaster

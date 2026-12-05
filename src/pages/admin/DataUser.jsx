import { useEffect, useMemo, useState } from 'react'
import { ButtonUni } from '../../components/atom/Button'
import { SearchBar } from '../../components/atom/SearchBar'
import { useCBTStore } from '../../data/store/useCBTStore'
import { apiRequest } from '../../api/client'
import ImportSantriDialog from '../../components/ImportSantriDialog'
import { ROLES, ROLE_LABEL, ROLE_DESC, isManagerRole } from '../../data/roles'

const DEFAULT_AVATAR = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%23e5e7eb'/%3E%3Ccircle cx='32' cy='24' r='12' fill='%239ca3af'/%3E%3Cellipse cx='32' cy='56' rx='20' ry='14' fill='%239ca3af'/%3E%3C/svg%3E"

const PAGE_SIZE = 20

const ROLE_META = {
  super_admin: { label: ROLE_LABEL.super_admin, badge: 'bg-th-purple/30 text-ink', card: 'border-th-purple', desc: ROLE_DESC.super_admin },
  admin: { label: ROLE_LABEL.admin, badge: 'bg-th-yellow/50 text-ink', card: 'border-th-yellow', desc: ROLE_DESC.admin },
  guru: { label: ROLE_LABEL.guru, badge: 'bg-th-green/30 text-ink', card: 'border-th-green', desc: ROLE_DESC.guru },
  santri: { label: ROLE_LABEL.santri, badge: 'bg-th-blue/30 text-th-blue-darker', card: 'border-th-blue', desc: ROLE_DESC.santri },
}

// Harus sesuai dengan aturan di backend (cbt-api). Hak akses mengikuti role yang sedang aktif.
const PERMISSIONS = [
  { label: 'Mengerjakan ujian sesuai kelas & jadwal', roles: ['santri'] },
  { label: 'Melihat nilai & pembahasan sendiri setelah ujian selesai', roles: ['santri'] },
  { label: 'Mengubah foto profil & password sendiri', roles: ['super_admin', 'admin', 'guru', 'santri'] },
  { label: 'Membuat ujian baru & menyusun soalnya', roles: ['super_admin', 'admin', 'guru'] },
  { label: 'Mengubah, menghapus & mengoreksi ujian miliknya sendiri', roles: ['super_admin', 'admin', 'guru'] },
  { label: 'Mengubah, menghapus & mengoreksi ujian milik guru lain', roles: ['super_admin', 'admin'] },
  { label: 'Melihat daftar santri & catatan pelanggaran', roles: ['super_admin', 'admin', 'guru'] },
  { label: 'Menambah, mengubah, menghapus & mengimpor akun guru dan santri', roles: ['super_admin', 'admin'] },
  { label: 'Reset password & mengaktifkan kembali santri yang disuspend', roles: ['super_admin', 'admin'] },
  { label: 'Mengelola data master (mapel, kelas, tahun ajaran, semester)', roles: ['super_admin', 'admin'] },
  { label: 'Mengelola akun Admin & Super Admin, memberi role Admin/Super Admin', roles: ['super_admin'] },
  { label: 'Melihat log aktivitas', roles: ['super_admin'] },
]

const emptyForm = {
  id: null,
  nama_lengkap: '',
  nama_panggilan: '',
  email: '',
  username: '',
  password: '',
  roles: ['santri'],
  primary_role: 'santri',
  status: 'active',
  nis: '',
  nisn: '',
  class_id: '',
  nip: '',
  subject_ids: [],
}

const inputClass = 'h-10 w-full rounded-lg border border-line bg-primary px-3 text-xs outline-none focus:border-th-grey disabled:opacity-60'

function formatDate(value) {
  if (!value) return 'Belum pernah'
  const d = new Date(String(value).replace(' ', 'T'))
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function randomPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.getRandomValues(new Uint32Array(8))
  return Array.from(bytes, (b) => chars[b % chars.length]).join('')
}

function RoleBadge({ role, primary = false }) {
  const meta = ROLE_META[role]
  return (
    <span
      title={primary ? 'Role utama (dipakai saat login)' : undefined}
      className={`inline-flex w-fit items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${meta?.badge || 'bg-page text-th-grey'} ${primary ? 'ring-1 ring-ink/30' : ''}`}
    >
      {meta?.label || role}
    </span>
  )
}

const sortRoles = (roles) => ROLES.filter((r) => roles.includes(r))

function StatusBadge({ status, online }) {
  if (status === 'suspended') {
    return <span className="inline-flex w-fit items-center whitespace-nowrap rounded-full bg-th-rose/20 px-2.5 py-1 text-xs font-medium text-th-rose-darker">Suspended</span>
  }
  if (status === 'in_progress') {
    return <span className="inline-flex w-fit items-center whitespace-nowrap rounded-full bg-th-yellow/40 px-2.5 py-1 text-xs font-medium text-ink">Sedang ujian</span>
  }
  return (
    <span className="inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full bg-th-green/25 px-2.5 py-1 text-xs font-medium text-ink">
      <span className={`size-1.5 rounded-full ${online ? 'bg-th-green-dark' : 'bg-th-offgrey'}`} aria-hidden="true" />
      {online ? 'Online' : 'Aktif'}
    </span>
  )
}

function Modal({ title, onClose, children, wide = false }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section role="dialog" aria-modal="true" aria-label={title} className={`flex max-h-[90vh] w-full ${wide ? 'max-w-2xl' : 'max-w-md'} flex-col gap-3 overflow-y-auto rounded-2xl border border-line bg-primary p-5`}>
        <h2 className="text-lg font-bold">{title}</h2>
        {children}
      </section>
    </div>
  )
}

function ConfirmDialog({ title, message, confirmLabel, onCancel, onConfirm }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 px-4 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel() }}>
      <section role="alertdialog" aria-modal="true" aria-label={title} className="w-full max-w-md overflow-hidden rounded-2xl bg-primary shadow-2xl">
        <div className="space-y-2 px-6 py-5">
          <h2 className="text-lg font-semibold">{title}</h2>
          <div className="flex gap-3 rounded-xl border border-th-rose p-3 text-xs text-th-grey">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-th-rose/20 text-th-rose-darker">
              <i className="fi fi-rr-triangle-warning" aria-hidden="true" />
            </span>
            <p>{message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-3 border-t border-line px-6 py-4">
          <ButtonUni type="button" onClick={onCancel} className="border border-line bg-primary text-th-grey hover:bg-page">Batal</ButtonUni>
          <ButtonUni type="button" onClick={onConfirm} className="bg-th-rose text-th-rose-darker hover:opacity-80">{confirmLabel}</ButtonUni>
        </div>
      </section>
    </div>
  )
}

function UserForm({ value, onChange, master, isSuperAdmin, isManager, isSelf, saving, onCancel, onSubmit }) {
  const isEdit = Boolean(value.id)
  const set = (patch) => onChange({ ...value, ...patch })
  const assignable = isSuperAdmin ? ROLES : ['guru', 'santri']
  // Role pengelola milik sendiri (Super Admin/Admin) dikunci agar tidak terkunci dari aplikasi
  const lockedRoles = isEdit && isSelf ? (value.originalRoles || '').split(',').filter((r) => isManagerRole(r)) : []
  const toggleRole = (r) => {
    if (lockedRoles.includes(r)) return
    const roles = value.roles.includes(r) ? value.roles.filter((x) => x !== r) : sortRoles([...value.roles, r])
    if (roles.length === 0) return // minimal satu role
    set({ roles, primary_role: roles.includes(value.primary_role) ? value.primary_role : roles[0] })
  }
  const toggleSubject = (id) => {
    const ids = value.subject_ids.includes(id) ? value.subject_ids.filter((s) => s !== id) : [...value.subject_ids, id]
    set({ subject_ids: ids })
  }

  return (
    <Modal title={isEdit ? 'Edit User' : 'Tambah User'} onClose={onCancel} wide>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs font-semibold text-th-grey">Role (boleh lebih dari satu)</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ROLES.map((r) => {
              const checked = value.roles.includes(r)
              const allowed = assignable.includes(r) && !lockedRoles.includes(r)
              return (
                <button
                  key={r}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  disabled={!allowed}
                  onClick={() => toggleRole(r)}
                  className={`relative cursor-pointer rounded-xl border p-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-40 ${checked ? `${ROLE_META[r].card} border-2 bg-page` : 'border-line hover:bg-page'}`}
                >
                  <span className={`absolute right-2 top-2 flex size-4 items-center justify-center rounded border text-[9px] ${checked ? 'border-ink bg-ink text-primary' : 'border-line'}`} aria-hidden="true">
                    {checked && <i className="fi fi-rr-check" />}
                  </span>
                  <p className="pr-5 text-sm font-semibold">{ROLE_META[r].label}</p>
                  <p className="text-[11px] leading-tight text-th-grey">{ROLE_META[r].desc}</p>
                </button>
              )
            })}
          </div>
          {value.roles.length > 1 && (
            <label className="flex flex-wrap items-center gap-2 text-xs text-th-grey">
              Role utama (dipakai saat login):
              <select aria-label="Role utama" value={value.primary_role} onChange={(e) => set({ primary_role: e.target.value })} className="h-8 rounded-lg border border-line bg-primary px-2 text-xs text-ink outline-none">
                {sortRoles(value.roles).map((r) => <option key={r} value={r}>{ROLE_META[r].label}</option>)}
              </select>
              <span>User bisa berganti role kapan saja dari menu profil.</span>
            </label>
          )}
          {lockedRoles.length > 0 && (
            <p className="text-[11px] text-th-grey">
              Anda bisa menambah role lain ke akun sendiri. Role {lockedRoles.map((r) => ROLE_META[r].label).join(' & ')} milik Anda tetap terkunci agar tidak tercabut.
            </p>
          )}
          {!isSuperAdmin && <p className="text-[11px] text-th-grey">Admin hanya dapat memberikan role Guru dan Santri.</p>}
        </fieldset>

        <fieldset className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-xs font-semibold text-th-grey">Data akun</legend>
          <input type="text" aria-label="Nama lengkap" placeholder="Nama lengkap" required value={value.nama_lengkap} onChange={(e) => set({ nama_lengkap: e.target.value })} className={inputClass} />
          <input type="text" aria-label="Nama panggilan" placeholder="Nama panggilan (opsional)" value={value.nama_panggilan} onChange={(e) => set({ nama_panggilan: e.target.value })} className={inputClass} />
          <input type="email" aria-label="Email" placeholder="Email" required={!value.roles.includes('santri')} value={value.email} onChange={(e) => set({ email: e.target.value })} className={inputClass} />
          {isEdit ? (
            <input type="text" aria-label="Username" value={value.username} disabled className={inputClass} />
          ) : (
            <input type="text" aria-label="Username" placeholder="Username (kosong = otomatis)" value={value.username} onChange={(e) => set({ username: e.target.value })} className={inputClass} />
          )}
          <div className="flex gap-2 sm:col-span-2">
            <input
              type="text"
              aria-label="Password"
              placeholder={isEdit ? 'Password baru (kosong = tidak diubah)' : 'Password (kosong = otomatis)'}
              value={value.password}
              onChange={(e) => set({ password: e.target.value })}
              className={inputClass}
            />
            <button type="button" onClick={() => set({ password: randomPassword() })} className="shrink-0 cursor-pointer rounded-lg border border-line px-3 text-xs text-th-grey hover:bg-page">
              Buat acak
            </button>
          </div>
          {!isEdit && !value.password && (
            <p className="text-[11px] text-th-grey sm:col-span-2">
              Password otomatis: santri = <code>123</code> (bisa diganti sendiri), lainnya = <code>GuruCBT2026!</code> (wajib diganti saat login pertama).
            </p>
          )}
          {isEdit && (
            <select aria-label="Status" value={value.status} onChange={(e) => set({ status: e.target.value })} disabled={isSelf} className={`${inputClass} sm:col-span-2`}>
              <option value="active">Aktif</option>
              <option value="suspended">Suspended</option>
            </select>
          )}
        </fieldset>

        {value.roles.includes('santri') && (
          <fieldset className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <legend className="mb-2 text-xs font-semibold text-th-grey">Data santri</legend>
            <input type="text" aria-label="NIS" placeholder="NIS" value={value.nis} onChange={(e) => set({ nis: e.target.value })} className={inputClass} />
            <input type="text" aria-label="NISN" placeholder="NISN (opsional)" value={value.nisn} onChange={(e) => set({ nisn: e.target.value })} className={inputClass} />
            <select aria-label="Kelas" value={value.class_id} onChange={(e) => set({ class_id: e.target.value })} className={inputClass}>
              <option value="">Tanpa kelas</option>
              {master.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </fieldset>
        )}

        {value.roles.includes('guru') && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-xs font-semibold text-th-grey">Data guru</legend>
            <input type="text" aria-label="NIP" placeholder="NIP (opsional)" value={value.nip} onChange={(e) => set({ nip: e.target.value })} disabled={!isManager} className={inputClass} />
            <p className="text-[11px] text-th-grey">Mata pelajaran yang diampu</p>
            <div className="flex flex-wrap gap-1.5">
              {master.subjects.length === 0 && <span className="text-xs text-th-grey">Belum ada mapel. Tambahkan di menu Data Master.</span>}
              {master.subjects.map((s) => {
                const active = value.subject_ids.includes(Number(s.id))
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={!isManager}
                    onClick={() => toggleSubject(Number(s.id))}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-xs transition-all disabled:cursor-not-allowed ${active ? 'border-th-green-dark bg-th-green/30 text-ink' : 'border-line text-th-grey hover:bg-page'}`}
                  >
                    {s.name}
                  </button>
                )
              })}
            </div>
          </fieldset>
        )}

        <div className="mt-1 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="cursor-pointer rounded-lg border border-line px-4 py-2 text-xs">Batal</button>
          <ButtonUni type="submit" disabled={saving} className="rounded-lg bg-th-grey px-4 py-2 text-xs text-primary">{saving ? 'Menyimpan...' : 'Simpan'}</ButtonUni>
        </div>
      </form>
    </Modal>
  )
}

function PermissionTable() {
  return (
    <section aria-label="Hak akses per role" className="overflow-x-auto rounded-2xl border border-line bg-primary">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="bg-th-offgrey/20 text-left text-xs text-th-grey">
            <th className="p-3 font-medium">Hak akses</th>
            {ROLES.map((r) => <th key={r} className="w-24 p-3 text-center font-medium">{ROLE_META[r].label}</th>)}
          </tr>
        </thead>
        <tbody>
          {PERMISSIONS.map((p) => (
            <tr key={p.label} className="border-t border-line">
              <td className="p-3">{p.label}</td>
              {ROLES.map((r) => (
                <td key={r} className="p-3 text-center">
                  {p.roles.includes(r)
                    ? <i className="fi fi-rr-check text-th-green-dark" aria-label="Boleh" />
                    : <span className="text-th-offgrey" aria-label="Tidak">—</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function DataUser() {
  const currentUser = useCBTStore((state) => state.userData)
  const checkAuth = useCBTStore((state) => state.checkAuth)
  const isSuperAdmin = currentUser?.role === 'super_admin'
  const isManager = isManagerRole(currentUser?.role)

  const [users, setUsers] = useState([])
  const [master, setMaster] = useState({ classes: [], subjects: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [classFilter, setClassFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [showPermissions, setShowPermissions] = useState(false)

  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [resetTarget, setResetTarget] = useState(null)
  const [resetPassword, setResetPassword] = useState('')
  const [confirm, setConfirm] = useState(null)
  const [selected, setSelected] = useState([])
  const [importOpen, setImportOpen] = useState(false)

  const fetchUsers = async () => {
    try {
      const res = await apiRequest('/users/manage.php')
      setUsers(res.data || [])
    } catch (err) {
      setError(err.message || 'Gagal memuat data user.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const init = async () => {
      const [, masterRes] = await Promise.all([
        fetchUsers(),
        apiRequest('/academic/master.php').catch(() => null),
      ])
      if (masterRes?.data) {
        setMaster({ classes: masterRes.data.classes || [], subjects: masterRes.data.subjects || [] })
      }
    }
    init()
  }, [])

  const counts = useMemo(() => {
    const c = { all: users.length, super_admin: 0, admin: 0, guru: 0, santri: 0, online: 0, suspended: 0 }
    users.forEach((u) => {
      ;(u.roles || [u.role]).forEach((r) => { c[r] = (c[r] || 0) + 1 })
      if (u.is_online) c.online++
      if (u.status === 'suspended') c.suspended++
    })
    return c
  }, [users])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return users.filter((u) => {
      const matchSearch = !q || [u.nama_lengkap, u.username, u.email, u.nis, u.nip, u.kelas]
        .some((v) => String(v || '').toLowerCase().includes(q))
      const matchRole = roleFilter === 'all' || (u.roles || [u.role]).includes(roleFilter)
      const matchStatus = statusFilter === 'all'
        || (statusFilter === 'online' ? u.is_online : statusFilter === 'suspended' ? u.status === 'suspended' : u.status !== 'suspended')
      const matchClass = classFilter === 'all' || String(u.class_id) === String(classFilter)
      return matchSearch && matchRole && matchStatus && matchClass
    })
  }, [users, search, roleFilter, statusFilter, classFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const subjectName = (id) => master.subjects.find((s) => Number(s.id) === Number(id))?.name

  // can_manage dihitung server: Super Admin semua akun, Admin hanya akun guru/santri
  const canEdit = (u) => Boolean(u.can_manage) || u.id === currentUser?.id
  const selectable = (u) => isManager && Boolean(u.can_manage) && u.id !== currentUser?.id

  const changeFilter = (setter) => (value) => {
    setter(value)
    setPage(1)
    setSelected([])
  }

  const flash = (message) => {
    setNotice(message)
    setTimeout(() => setNotice(''), 4000)
  }

  const openCreate = () => {
    setError('')
    const start = roleFilter !== 'all' && (isSuperAdmin || ['guru', 'santri'].includes(roleFilter)) ? roleFilter : 'santri'
    setForm({ ...emptyForm, roles: [start], primary_role: start })
  }

  const openEdit = (u) => {
    setError('')
    setForm({
      ...emptyForm,
      id: u.id,
      nama_lengkap: u.nama_lengkap || '',
      nama_panggilan: u.nama_panggilan || '',
      email: u.email || '',
      username: u.username || '',
      roles: sortRoles(u.roles || [u.role]),
      primary_role: u.role,
      originalRoles: sortRoles(u.roles || [u.role]).join(','),
      originalPrimary: u.role,
      status: u.status === 'suspended' ? 'suspended' : 'active',
      nis: u.nis || '',
      nisn: u.nisn || '',
      class_id: u.class_id ?? '',
      nip: u.nip || '',
      subject_ids: (u.subject_ids || []).map(Number),
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    const f = form
    const roleFields = {
      ...(f.roles.includes('santri') ? { nis: f.nis, nisn: f.nisn, class_id: f.class_id } : {}),
      ...(f.roles.includes('guru') && isManager ? { nip: f.nip, subject_ids: f.subject_ids } : {}),
    }
    const rolesChanged = sortRoles(f.roles).join(',') !== f.originalRoles || f.primary_role !== f.originalPrimary
    try {
      if (f.id) {
        await apiRequest('/users/manage.php', {
          method: 'PUT',
          body: {
            id: f.id,
            nama_lengkap: f.nama_lengkap,
            nama_panggilan: f.nama_panggilan,
            email: f.email,
            ...(f.id !== currentUser?.id ? { status: f.status } : {}),
            ...(rolesChanged ? { roles: f.roles, primary_role: f.primary_role } : {}),
            ...(f.password ? { password: f.password } : {}),
            ...roleFields,
          },
        })
        flash(`Data ${f.nama_lengkap} diperbarui.${f.password ? ` Password baru: ${f.password}` : ''}${f.id === currentUser?.id && rolesChanged ? ' Ganti role aktif lewat menu profil (klik nama di kiri atas).' : ''}`)
        if (f.id === currentUser?.id) await checkAuth()
      } else {
        await apiRequest('/users/manage.php', {
          method: 'POST',
          body: {
            roles: f.roles,
            primary_role: f.primary_role,
            nama_lengkap: f.nama_lengkap,
            nama_panggilan: f.nama_panggilan,
            email: f.email,
            username: f.username,
            password: f.password,
            ...roleFields,
          },
        })
        flash(`${sortRoles(f.roles).map((r) => ROLE_META[r].label).join(' + ')} ${f.nama_lengkap} ditambahkan.${f.password ? ` Password: ${f.password}` : ''}`)
      }
      setForm(null)
      await fetchUsers()
    } catch (err) {
      setError(err.message || 'Gagal menyimpan user.')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleStatus = async (u) => {
    setError('')
    try {
      if (u.status === 'suspended' && u.role === 'santri') {
        await apiRequest('/users/manage.php', { method: 'PUT', body: { id: u.id, action: 'unsuspend_student' } })
      } else {
        await apiRequest('/users/manage.php', { method: 'PUT', body: { id: u.id, status: u.status === 'suspended' ? 'active' : 'suspended' } })
      }
      await fetchUsers()
    } catch (err) {
      setError(err.message || 'Gagal mengubah status.')
    }
  }

  const handleResetPassword = async (e) => {
    e.preventDefault()
    if (!resetTarget || !resetPassword) return
    setSaving(true)
    setError('')
    try {
      await apiRequest('/users/manage.php', { method: 'PUT', body: { id: resetTarget.id, password: resetPassword } })
      flash(`Password ${resetTarget.nama_lengkap} direset menjadi: ${resetPassword} `)
      setResetTarget(null)
      await fetchUsers()
    } catch (err) {
      setError(err.message || 'Gagal mereset password.')
    } finally {
      setSaving(false)
    }
  }

  const resetRequests = users.filter((u) => u.reset_requested_at)

  const handleDismissRequest = async (u) => {
    setError('')
    try {
      await apiRequest('/users/manage.php', { method: 'PUT', body: { id: u.id, action: 'dismiss_reset_request' } })
      await fetchUsers()
    } catch (err) {
      setError(err.message || 'Gagal mengabaikan permintaan.')
    }
  }

  const runConfirm = async () => {
    const action = confirm
    setConfirm(null)
    setError('')
    try {
      if (action.type === 'delete') {
        await apiRequest(`/users/manage.php?id=${action.user.id}`, { method: 'DELETE' })
        flash(`${action.user.nama_lengkap} dihapus.`)
      } else if (action.type === 'bulk-delete') {
        await apiRequest('/users/manage.php', { method: 'DELETE', body: { ids: selected } })
        flash(`${selected.length} user dihapus.`)
        setSelected([])
      } else if (action.type === 'bulk-password') {
        await apiRequest('/users/manage.php', { method: 'PUT', body: { action: 'require_password_change', ids: selected } })
        flash(`${selected.length} user wajib ganti password saat login berikutnya.`)
        setSelected([])
      } else if (action.type === 'bulk-status') {
        await apiRequest('/users/manage.php', { method: 'PUT', body: { action: 'bulk_status', status: action.status, ids: selected } })
        flash(`${selected.length} user ${action.status === 'suspended' ? 'disuspend' : 'diaktifkan'}.`)
        setSelected([])
      }
      await fetchUsers()
    } catch (err) {
      setError(err.message || 'Aksi gagal.')
    }
  }

  const pageSelectable = pageRows.filter(selectable).map((u) => u.id)
  const allPageSelected = pageSelectable.length > 0 && pageSelectable.every((id) => selected.includes(id))
  const toggleSelectPage = () => {
    setSelected(allPageSelected ? selected.filter((id) => !pageSelectable.includes(id)) : [...new Set([...selected, ...pageSelectable])])
  }
  const toggleSelect = (id) => setSelected(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id])

  const gridCols = `${isManager ? '20px ' : ''}minmax(230px,2fr) 150px minmax(150px,1.4fr) 110px 120px 140px`

  const roleCards = [
    { key: 'all', label: 'Semua User', desc: `${counts.online} online · ${counts.suspended} suspended`, card: 'border-th-grey' },
    ...ROLES.map((r) => ({ key: r, label: ROLE_META[r].label, desc: ROLE_META[r].desc, card: ROLE_META[r].card })),
  ]

  if (!isManager) {
    return <p className="py-8 text-center text-sm text-th-grey">Halaman ini khusus Super Admin dan Admin.</p>
  }

  return (
    <>
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="shrink-0 text-3xl font-bold font-title md:text-4xl">User & Role</h1>
            <p className="text-sm text-th-grey">Kelola akun, role, dan hak akses. Satu orang bisa memiliki beberapa role.</p>
          </div>
          <div className="flex gap-2">
            <ButtonUni type="button" onClick={() => setShowPermissions(!showPermissions)} className="h-10 rounded-lg border border-line bg-primary px-4 text-sm text-th-grey hover:bg-page">
              <i className="fi fi-rr-lock mr-2" aria-hidden="true" />
              {showPermissions ? 'Tutup Hak Akses' : 'Hak Akses Role'}
            </ButtonUni>
            <ButtonUni type="button" onClick={() => setImportOpen(true)} className="h-10 rounded-lg border border-line bg-primary px-4 text-sm text-th-grey hover:bg-page">
              <i className="fi fi-rr-file-import mr-2" aria-hidden="true" />
              Import Santri
            </ButtonUni>
            <ButtonUni type="button" onClick={openCreate} className="h-10 shrink-0 rounded-lg bg-th-grey px-4 text-sm text-primary">
              + Tambah User
            </ButtonUni>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {roleCards.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => changeFilter(setRoleFilter)(c.key)}
              aria-pressed={roleFilter === c.key}
              className={`cursor-pointer rounded-2xl border bg-primary p-4 text-left transition-all hover:shadow-sm ${roleFilter === c.key ? `${c.card} border-2` : 'border-line'}`}
            >
              <p className="text-xs text-th-grey">{c.label}</p>
              <p className="text-2xl font-bold">{counts[c.key] ?? 0}</p>
              <p className="truncate text-[11px] text-th-grey">{c.desc}</p>
            </button>
          ))}
        </div>

        {showPermissions && <PermissionTable />}

        <div className="flex min-w-0 w-full flex-wrap items-center gap-2">
          <SearchBar placeholder="Cari nama, username, email, NIS, NIP, kelas..." value={search} onChange={(event) => changeFilter(setSearch)(event.target.value)} className="h-10 w-full flex-1" />
          <select aria-label="Filter status" value={statusFilter} onChange={(e) => changeFilter(setStatusFilter)(e.target.value)} className="h-10 w-40 shrink-0 rounded-lg border border-line bg-primary px-3 text-sm text-th-grey outline-none focus:border-th-grey">
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="online">Sedang online</option>
            <option value="suspended">Suspended</option>
          </select>
          {(roleFilter === 'santri' || roleFilter === 'all') && (
            <select aria-label="Filter kelas" value={classFilter} onChange={(e) => changeFilter(setClassFilter)(e.target.value)} className="h-10 w-40 shrink-0 rounded-lg border border-line bg-primary px-3 text-sm text-th-grey outline-none focus:border-th-grey">
              <option value="all">Semua Kelas</option>
              {master.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
        </div>
      </header>

      {error && <p role="alert" className="rounded-lg bg-th-rose/20 px-3 py-2 text-xs text-th-rose-darker">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-th-green/25 px-3 py-2 text-xs text-ink">{notice}</p>}

      {resetRequests.length > 0 && (
        <section aria-label="Permintaan reset password" className="flex flex-col gap-2 rounded-2xl border border-th-yellow bg-th-yellow/20 p-4">
          <p className="text-sm font-semibold">
            <i className="fi fi-rr-key mr-2" aria-hidden="true" />
            {resetRequests.length} permintaan reset password
          </p>
          {resetRequests.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm">
              <span className="font-medium">{u.nama_lengkap}</span>
              <span className="text-xs text-th-grey">@{u.username}{u.kelas ? ` · Kelas ${u.kelas}` : ''} · diminta {formatDate(u.reset_requested_at)}</span>
              <span className="flex-1" />
              {canEdit(u) && (
                <button type="button" onClick={() => { setResetTarget(u); setResetPassword(randomPassword()) }} className="cursor-pointer rounded-lg bg-th-grey px-3 py-1.5 text-xs text-primary">Reset password</button>
              )}
              {canEdit(u) && <button type="button" onClick={() => handleDismissRequest(u)} className="cursor-pointer rounded-lg border border-line px-3 py-1.5 text-xs text-th-grey hover:bg-page">Abaikan</button>}
            </div>
          ))}
        </section>
      )}

      {isManager && selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-primary px-4 py-2 text-sm">
          <span className="font-medium">{selected.length} user dipilih</span>
          <span className="flex-1" />
          <button type="button" onClick={() => setConfirm({ type: 'bulk-status', status: 'active', title: 'Aktifkan user?', message: `${selected.length} user akan diaktifkan.`, label: 'Ya, Aktifkan' })} className="cursor-pointer rounded-lg border border-line px-3 py-1.5 text-xs hover:bg-page">Aktifkan</button>
          <button type="button" onClick={() => setConfirm({ type: 'bulk-status', status: 'suspended', title: 'Suspend user?', message: `${selected.length} user tidak akan bisa login sampai diaktifkan kembali.`, label: 'Ya, Suspend' })} className="cursor-pointer rounded-lg border border-line px-3 py-1.5 text-xs hover:bg-page">Suspend</button>
          <button type="button" onClick={() => setConfirm({ type: 'bulk-password', title: 'Wajibkan ganti password?', message: `${selected.length} user harus membuat password baru saat login berikutnya.`, label: 'Ya, Wajibkan' })} className="cursor-pointer rounded-lg border border-line px-3 py-1.5 text-xs hover:bg-page">Wajib ganti password</button>
          <button type="button" onClick={() => setConfirm({ type: 'bulk-delete', title: 'Hapus user?', message: `${selected.length} user akan dihapus dan tidak bisa dikembalikan.`, label: 'Ya, Hapus' })} className="cursor-pointer rounded-lg border border-th-rose px-3 py-1.5 text-xs text-th-rose-darker hover:bg-page">Hapus</button>
          <button type="button" onClick={() => setSelected([])} className="cursor-pointer px-2 text-xs text-th-grey">Batal</button>
        </div>
      )}

      <section aria-label="Daftar user" className="min-w-0 w-full overflow-x-auto">
        <div className="min-w-[900px]">
          <div className="grid items-center gap-4 rounded-t-2xl bg-th-offgrey/20 p-4 text-sm text-th-grey" style={{ gridTemplateColumns: gridCols }}>
            {isManager && <input type="checkbox" aria-label="Pilih semua di halaman ini" checked={allPageSelected} onChange={toggleSelectPage} />}
            <span>Nama & email</span>
            <span>Role</span>
            <span>Detail</span>
            <span>Status</span>
            <span>Login terakhir</span>
            <span className="text-right">Aksi</span>
          </div>

          {loading ? (
            <p className="rounded-b-2xl bg-primary py-8 text-center text-sm text-th-grey">Memuat data user...</p>
          ) : pageRows.length > 0 ? pageRows.map((u, index) => {
            const roles = sortRoles(u.roles || [u.role])
            const detail = [
              roles.includes('santri') && [u.kelas ? `Kelas ${u.kelas}` : 'Tanpa kelas', u.nis && `NIS ${u.nis}`].filter(Boolean).join(' · '),
              roles.includes('guru') && [u.nip && `NIP ${u.nip}`, (u.subject_ids || []).map(subjectName).filter(Boolean).join(', ') || 'Belum ada mapel'].filter(Boolean).join(' · '),
              !roles.includes('santri') && !roles.includes('guru') && (roles.includes('super_admin') ? 'Akses penuh' : 'Pengelola guru & santri'),
            ].filter(Boolean).join(' | ')
            return (
              <div
                key={u.id}
                className={`grid items-center gap-4 border-t border-line bg-primary p-4 text-sm ${index === pageRows.length - 1 ? 'rounded-b-2xl' : ''}`}
                style={{ gridTemplateColumns: gridCols }}
              >
                {isManager && (
                  <input type="checkbox" aria-label={`Pilih ${u.nama_lengkap}`} disabled={!selectable(u)} checked={selected.includes(u.id)} onChange={() => toggleSelect(u.id)} />
                )}
                <div className="flex min-w-0 items-center gap-3">
                  <img src={u.avatar || DEFAULT_AVATAR} alt="" onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = DEFAULT_AVATAR }} className="size-9 shrink-0 rounded-lg object-cover" />
                  <div className="min-w-0">
                    <p className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate font-medium">{u.nama_lengkap || '-'}</span>
                      {u.id === currentUser?.id && <span className="text-xs text-th-grey">(Anda)</span>}
                      {u.reset_requested_at && <span title="Meminta reset password" className="shrink-0 rounded-full bg-th-rose/25 px-1.5 text-[10px] text-th-rose-darker">minta reset</span>}
                      {u.must_change_password && <span title="Wajib ganti password saat login" className="shrink-0 rounded-full bg-th-yellow/50 px-1.5 text-[10px] text-ink">pw sementara</span>}
                    </p>
                    <p className="truncate text-xs text-th-grey" title={u.email || ''}>@{u.username}{u.email ? ` · ${u.email}` : ''}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {roles.map((r) => <RoleBadge key={r} role={r} primary={roles.length > 1 && r === u.role} />)}
                </div>
                <span className="truncate text-xs text-th-grey" title={detail}>{detail}</span>
                <StatusBadge status={u.status} online={u.is_online} />
                <span className="text-xs text-th-grey">{formatDate(u.last_login_at)}</span>
                <div className="flex items-center justify-end gap-1">
                  {canEdit(u) ? (
                    <>
                      <button type="button" aria-label={`Edit ${u.nama_lengkap}`} title="Edit" onClick={() => openEdit(u)} className="cursor-pointer rounded-lg border border-line p-2 text-th-grey hover:bg-page">
                        <i className="fi fi-rr-edit" aria-hidden="true" />
                      </button>
                      <button type="button" aria-label={`Reset password ${u.nama_lengkap}`} title="Reset password" onClick={() => { setResetTarget(u); setResetPassword(randomPassword()) }} className="cursor-pointer rounded-lg border border-line p-2 text-th-grey hover:bg-page">
                        <i className="fi fi-rr-key" aria-hidden="true" />
                      </button>
                      {u.id !== currentUser?.id && (
                        <button
                          type="button"
                          aria-label={u.status === 'suspended' ? `Aktifkan ${u.nama_lengkap}` : `Suspend ${u.nama_lengkap}`}
                          title={u.status === 'suspended' ? 'Aktifkan' : 'Suspend'}
                          onClick={() => handleToggleStatus(u)}
                          className="cursor-pointer rounded-lg border border-line p-2 text-th-grey hover:bg-page disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <i className={`fi ${u.status === 'suspended' ? 'fi-rr-check-circle' : 'fi-rr-ban'}`} aria-hidden="true" />
                        </button>
                      )}
                      {isManager && u.id !== currentUser?.id && (
                        <button type="button" aria-label={`Hapus ${u.nama_lengkap}`} title="Hapus" onClick={() => setConfirm({ type: 'delete', user: u, title: 'Hapus user?', message: `${u.nama_lengkap} beserta data terkait tidak bisa dikembalikan.`, label: 'Ya, Hapus' })} className="cursor-pointer rounded-lg border border-line p-2 text-th-rose-darker hover:bg-page">
                          <i className="fi fi-rr-trash" aria-hidden="true" />
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="text-xs text-th-grey">-</span>
                  )}
                </div>
              </div>
            )
          }) : (
            <p className="rounded-b-2xl bg-primary py-8 text-center text-sm text-th-grey">Tidak ada user yang cocok dengan filter.</p>
          )}
        </div>
      </section>

      <nav aria-label="Halaman" className="flex flex-wrap items-center justify-between gap-2 pb-40 text-xs text-th-grey">
        <span>
          {filtered.length === 0 ? '0 user' : `${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, filtered.length)} dari ${filtered.length} user`}
        </span>
        <div className="flex items-center gap-1">
          <button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} className="cursor-pointer rounded-lg border border-line bg-primary px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40">Sebelumnya</button>
          <span className="px-2">Hal. {currentPage} / {totalPages}</span>
          <button type="button" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)} className="cursor-pointer rounded-lg border border-line bg-primary px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40">Berikutnya</button>
        </div>
      </nav>

      {form && (
        <UserForm
          value={form}
          onChange={setForm}
          master={master}
          isSuperAdmin={isSuperAdmin}
          isManager={isManager}
          isSelf={form.id === currentUser?.id}
          saving={saving}
          onCancel={() => setForm(null)}
          onSubmit={handleSubmit}
        />
      )}

      {resetTarget && (
        <Modal title={`Reset password ${resetTarget.nama_lengkap}`} onClose={() => setResetTarget(null)}>
          <form onSubmit={handleResetPassword} className="flex flex-col gap-3">
            <p className="text-xs text-th-grey">Berikan password ini kepada user. Guru/admin akan diminta membuat password baru saat login; santri bisa menggantinya sendiri lewat menu profil.</p>
            <div className="flex gap-2">
              <input type="text" aria-label="Password baru" required value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} className={inputClass} />
              <button type="button" onClick={() => setResetPassword(randomPassword())} className="shrink-0 cursor-pointer rounded-lg border border-line px-3 text-xs text-th-grey hover:bg-page">Acak lagi</button>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResetTarget(null)} className="cursor-pointer rounded-lg border border-line px-4 py-2 text-xs">Batal</button>
              <ButtonUni type="submit" disabled={saving} className="rounded-lg bg-th-grey px-4 py-2 text-xs text-primary">{saving ? 'Menyimpan...' : 'Reset Password'}</ButtonUni>
            </div>
          </form>
        </Modal>
      )}

      {importOpen && (
        <ImportSantriDialog
          classes={master.classes}
          onClose={() => setImportOpen(false)}
          onImported={(message) => { flash(message); fetchUsers() }}
        />
      )}

      {confirm && (
        <ConfirmDialog title={confirm.title} message={confirm.message} confirmLabel={confirm.label} onCancel={() => setConfirm(null)} onConfirm={runConfirm} />
      )}
    </>
  )
}

export default DataUser

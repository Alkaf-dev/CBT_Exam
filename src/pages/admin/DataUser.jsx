import { useEffect, useMemo, useState } from 'react'
import { ButtonUni } from '../../components/atom/Button'
import { SearchBar } from '../../components/atom/SearchBar'
import { useCBTStore } from '../../data/store/useCBTStore'
import { apiRequest } from '../../api/client'

const DEFAULT_AVATAR = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%23e5e7eb'/%3E%3Ccircle cx='32' cy='24' r='12' fill='%239ca3af'/%3E%3Cellipse cx='32' cy='56' rx='20' ry='14' fill='%239ca3af'/%3E%3C/svg%3E"

const ROLE_LABEL = { super_admin: 'Super Admin', guru: 'Guru', santri: 'Santri' }

const emptyForm = { nama_lengkap: '', nama_panggilan: '', email: '', username: '', password: '', role: 'santri' }
const emptyEdit = { id: null, nama_lengkap: '', nama_panggilan: '', email: '', password: '', role: 'santri', status: 'active' }

function StatusBadge({ status }) {
  const suspended = status === 'suspended'
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${suspended ? 'bg-th-rose/20 text-th-rose-darker' : 'bg-th-blue/20 text-th-blue-dark'}`}>
      {suspended ? 'Suspended' : 'Aktif'}
    </span>
  )
}

function DeleteUserDialog({ user, onCancel, onConfirm }) {
  if (!user) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 px-4 backdrop-blur-sm"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel() }}
    >
      <section role="alertdialog" aria-modal="true" aria-labelledby="delete-user-title" className="w-full max-w-md overflow-hidden rounded-2xl bg-primary shadow-2xl">
        <div className="space-y-2 px-6 py-5">
          <h2 id="delete-user-title" className="text-lg font-semibold">Delete User?</h2>
          <p className="text-sm text-th-grey">Apakah Anda yakin mau menghapus user ini?</p>
          <div className="flex gap-3 rounded-xl border border-th-rose p-3 text-xs text-th-grey">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-th-rose/20 text-th-rose-darker">
              <i className="fi fi-rr-triangle-warning" aria-hidden="true" />
            </span>
            <p>Bila anda setuju maka user dan data terkait tidak bisa dikembalikan.</p>
          </div>
        </div>
        <div className="flex justify-end gap-3 border-t border-line px-6 py-4">
          <ButtonUni type="button" onClick={onCancel} className="border border-line bg-primary text-th-grey hover:bg-page">Tidak</ButtonUni>
          <ButtonUni type="button" onClick={onConfirm} className="bg-th-rose text-th-rose-darker hover:opacity-80">Ya, Hapus</ButtonUni>
        </div>
      </section>
    </div>
  )
}

function DataUser() {
  const currentUser = useCBTStore((state) => state.userData)
  const isSuperAdmin = currentUser?.role === 'super_admin'

  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('Semua')

  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [editOpen, setEditOpen] = useState(false)
  const [edit, setEdit] = useState(emptyEdit)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [saving, setSaving] = useState(false)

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
      await fetchUsers()
    }
    init()
  }, [])

  const filtered = useMemo(() => users.filter((u) => {
    const q = search.trim().toLowerCase()
    const matchSearch =
      (u.nama_lengkap || '').toLowerCase().includes(q) ||
      (u.username || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q)
    const matchRole = roleFilter === 'Semua' || u.role === roleFilter
    return matchSearch && matchRole
  }), [users, search, roleFilter])

  const handleCreate = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await apiRequest('/users/manage.php', {
        method: 'POST',
        body: {
          role: form.role,
          nama_lengkap: form.nama_lengkap,
          nama_panggilan: form.nama_panggilan,
          email: form.email,
          username: form.username,
          password: form.password,
        },
      })
      setForm(emptyForm)
      setFormOpen(false)
      await fetchUsers()
    } catch (err) {
      setError(err.message || 'Gagal membuat user.')
    } finally {
      setSaving(false)
    }
  }

  const openEdit = (u) => {
    setEdit({
      id: u.id,
      nama_lengkap: u.nama_lengkap || '',
      nama_panggilan: u.nama_panggilan || '',
      email: u.email || '',
      password: '',
      role: u.role || 'santri',
      status: u.status === 'suspended' ? 'suspended' : 'active',
    })
    setEditOpen(true)
  }

  const handleUpdate = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await apiRequest('/users/manage.php', {
        method: 'PUT',
        body: {
          id: edit.id,
          nama_lengkap: edit.nama_lengkap,
          nama_panggilan: edit.nama_panggilan,
          email: edit.email,
          role: edit.role,
          status: edit.status,
          ...(edit.password ? { password: edit.password } : {}),
        },
      })
      setEditOpen(false)
      setEdit(emptyEdit)
      await fetchUsers()
    } catch (err) {
      setError(err.message || 'Gagal memperbarui user.')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleStatus = async (u) => {
    setError('')
    try {
      await apiRequest('/users/manage.php', {
        method: 'PUT',
        body: { id: u.id, status: u.status === 'suspended' ? 'active' : 'suspended' },
      })
      await fetchUsers()
    } catch (err) {
      setError(err.message || 'Gagal mengubah status.')
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setError('')
    try {
      await apiRequest(`/users/manage.php?id=${deleteTarget.id}`, { method: 'DELETE' })
      setUsers((current) => current.filter((u) => u.id !== deleteTarget.id))
    } catch (err) {
      setError(err.message || 'Gagal menghapus user.')
    } finally {
      setDeleteTarget(null)
    }
  }

  return (
    <>
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="shrink-0 text-3xl font-bold font-title md:text-4xl">User</h1>
          {isSuperAdmin && (
            <ButtonUni type="button" onClick={() => { setForm(emptyForm); setFormOpen(true) }} className="h-10 shrink-0 rounded-lg bg-th-grey px-4 text-sm text-primary">
              + Tambah User
            </ButtonUni>
          )}
        </div>

        <div className="flex min-w-0 w-full flex-wrap items-center gap-2">
          <SearchBar placeholder="Cari nama, username, email..." value={search} onChange={(event) => setSearch(event.target.value)} className="h-10 w-full flex-1" />
          <select
            aria-label="Filter role"
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value)}
            className="h-10 w-40 shrink-0 rounded-lg border border-line bg-primary px-3 text-sm text-th-grey outline-none focus:border-th-grey"
          >
            <option value="Semua">Semua Role</option>
            <option value="super_admin">Super Admin</option>
            <option value="guru">Guru</option>
            <option value="santri">Santri</option>
          </select>
        </div>
      </header>

      {error && <p role="alert" className="rounded-lg bg-th-rose/20 px-3 py-2 text-xs text-th-rose-darker">{error}</p>}

      <section aria-label="Daftar user" className="min-w-0 w-full overflow-x-auto pb-40">
        <div className="w-max min-w-full">
          <div className="grid min-w-[860px] grid-cols-[minmax(200px,1.3fr)_minmax(150px,1fr)_minmax(200px,1.3fr)_120px_110px_120px] items-center gap-4 rounded-t-2xl bg-th-offgrey/20 p-4 text-sm text-th-grey">
            <span>Full name</span>
            <span>Username</span>
            <span>Email address</span>
            <span>Role</span>
            <span>Status</span>
            <span className="text-right">Action</span>
          </div>

          {loading ? (
            <p className="bg-primary py-8 text-center text-sm text-th-grey rounded-b-2xl">Memuat data user...</p>
          ) : filtered.length > 0 ? filtered.map((u, index) => (
            <div
              key={u.id}
              className={`grid min-w-[860px] grid-cols-[minmax(200px,1.3fr)_minmax(150px,1fr)_minmax(200px,1.3fr)_120px_110px_120px] items-center gap-4 border-t border-line bg-primary p-4 text-sm ${index === filtered.length - 1 ? 'rounded-b-2xl' : ''}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <img src={u.avatar || DEFAULT_AVATAR} alt="" onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = DEFAULT_AVATAR }} className="size-9 shrink-0 rounded-lg object-cover" />
                <span className="truncate font-medium">{u.nama_lengkap || '-'}</span>
              </div>
              <span className="truncate text-th-grey">{u.username || '-'}</span>
              <span className="truncate text-th-grey">{u.email || '-'}</span>
              <span className="text-th-grey">{ROLE_LABEL[u.role] || u.role}</span>
              <StatusBadge status={u.status} />
              <div className="flex items-center justify-end gap-1.5">
                {isSuperAdmin ? (
                  <>
                    <button type="button" aria-label="Edit user" title="Edit" onClick={() => openEdit(u)} className="cursor-pointer rounded-lg border border-line p-2 text-th-grey hover:bg-page">
                      <i className="fi fi-rr-edit" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={u.status === 'suspended' ? 'Aktifkan user' : 'Suspend user'}
                      title={u.status === 'suspended' ? 'Aktifkan' : 'Suspend'}
                      onClick={() => handleToggleStatus(u)}
                      className="cursor-pointer rounded-lg border border-line p-2 text-th-grey hover:bg-page"
                    >
                      <i className={`fi ${u.status === 'suspended' ? 'fi-rr-check-circle' : 'fi-rr-ban'}`} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Hapus user"
                      title="Hapus"
                      disabled={u.id === currentUser?.id}
                      onClick={() => setDeleteTarget(u)}
                      className="cursor-pointer rounded-lg border border-line p-2 text-th-rose-darker hover:bg-page disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <i className="fi fi-rr-trash" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <span className="text-xs text-th-grey">-</span>
                )}
              </div>
            </div>
          )) : (
            <p className="bg-primary py-8 text-center text-sm text-th-grey rounded-b-2xl">Tidak ada user yang cocok dengan pencarian.</p>
          )}
        </div>
      </section>

      <DeleteUserDialog user={deleteTarget} onCancel={() => setDeleteTarget(null)} onConfirm={handleDelete} />

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setFormOpen(false) }}>
          <form onSubmit={handleCreate} className="flex w-full max-w-md flex-col gap-3 rounded-2xl border border-line bg-primary p-5">
            <h2 className="text-lg font-bold">Tambah User</h2>
            <input type="text" placeholder="Nama Lengkap" value={form.nama_lengkap} onChange={(e) => setForm({ ...form, nama_lengkap: e.target.value })} required className="h-10 rounded-lg border border-line bg-primary px-3 text-xs" />
            <input type="text" placeholder="Nama Panggilan (opsional)" value={form.nama_panggilan} onChange={(e) => setForm({ ...form, nama_panggilan: e.target.value })} className="h-10 rounded-lg border border-line bg-primary px-3 text-xs" />
            <input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required className="h-10 rounded-lg border border-line bg-primary px-3 text-xs" />
            <input type="text" placeholder="Username (opsional)" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="h-10 rounded-lg border border-line bg-primary px-3 text-xs" />
            <input type="text" placeholder="Password (kosong = otomatis)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="h-10 rounded-lg border border-line bg-primary px-3 text-xs" />
            <select aria-label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="h-10 rounded-lg border border-line bg-primary px-3 text-xs">
              <option value="super_admin">Super Admin</option>
              <option value="guru">Guru</option>
              <option value="santri">Santri</option>
            </select>
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-line px-4 py-2 text-xs">Batal</button>
              <ButtonUni type="submit" disabled={saving} className="rounded-lg bg-th-grey px-4 py-2 text-xs text-primary">{saving ? 'Menyimpan...' : 'Simpan'}</ButtonUni>
            </div>
          </form>
        </div>
      )}

      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditOpen(false) }}>
          <form onSubmit={handleUpdate} className="flex w-full max-w-md flex-col gap-3 rounded-2xl border border-line bg-primary p-5">
            <h2 className="text-lg font-bold">Edit User</h2>
            <input type="text" placeholder="Nama Lengkap" value={edit.nama_lengkap} onChange={(e) => setEdit({ ...edit, nama_lengkap: e.target.value })} required className="h-10 rounded-lg border border-line bg-primary px-3 text-xs" />
            <input type="text" placeholder="Nama Panggilan" value={edit.nama_panggilan} onChange={(e) => setEdit({ ...edit, nama_panggilan: e.target.value })} className="h-10 rounded-lg border border-line bg-primary px-3 text-xs" />
            <input type="email" placeholder="Email" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} required className="h-10 rounded-lg border border-line bg-primary px-3 text-xs" />
            <input type="text" placeholder="Password baru (kosong = tidak diubah)" value={edit.password} onChange={(e) => setEdit({ ...edit, password: e.target.value })} className="h-10 rounded-lg border border-line bg-primary px-3 text-xs" />
            <select aria-label="Role" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })} disabled={edit.id === currentUser?.id} className="h-10 rounded-lg border border-line bg-primary px-3 text-xs disabled:opacity-60">
              <option value="super_admin">Super Admin</option>
              <option value="guru">Guru</option>
              <option value="santri">Santri</option>
            </select>
            <select aria-label="Status" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })} className="h-10 rounded-lg border border-line bg-primary px-3 text-xs">
              <option value="active">Aktif</option>
              <option value="suspended">Suspended</option>
            </select>
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setEditOpen(false)} className="rounded-lg border border-line px-4 py-2 text-xs">Batal</button>
              <ButtonUni type="submit" disabled={saving} className="rounded-lg bg-th-grey px-4 py-2 text-xs text-primary">{saving ? 'Menyimpan...' : 'Simpan'}</ButtonUni>
            </div>
          </form>
        </div>
      )}
    </>
  )
}

export default DataUser

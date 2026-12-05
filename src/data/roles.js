// Daftar role & helper hak akses. Urutan = dari hak akses tertinggi.
export const ROLES = ['super_admin', 'admin', 'guru', 'santri']

export const ROLE_LABEL = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  guru: 'Guru',
  santri: 'Santri',
}

export const ROLE_DESC = {
  super_admin: 'Mengelola seluruh aplikasi tanpa batas',
  admin: 'Mengelola guru, santri, ujian & data master',
  guru: 'Mengelola ujian & nilai miliknya',
  santri: 'Mengerjakan ujian',
}

/** Super Admin, Admin, atau Guru: boleh masuk area /admin */
export const isStaffRole = (role) => ['super_admin', 'admin', 'guru'].includes(role)

/** Super Admin atau Admin: pengelola akun & data master */
export const isManagerRole = (role) => ['super_admin', 'admin'].includes(role)

export const homeForRole = (role) => (isStaffRole(role) ? '/admin' : '/')

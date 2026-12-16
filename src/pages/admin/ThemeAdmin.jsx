import { ThemeLayout } from '../Theme'
import { useCBTStore } from '../../data/store/useCBTStore'
import { AdminSummaryProvider, useAdminSummary } from '../../hooks/useAdminSummary'

const adminNavigationLinks = [
  { title: 'Dashboard', icon: 'fi-rr-house-blank', activeIcon: 'fi-sr-house-blank', to: '/admin', end: true },
  { title: 'Daftar Ujian', icon: 'fi-rr-clipboard', activeIcon: 'fi-sr-clipboard', to: '/admin/daftar-ujian', badgeKey: 'ujian' },
  { title: 'Pantau Ujian', icon: 'fi-rr-screen', activeIcon: 'fi-sr-screen', to: '/admin/pantau-ujian', badgeKey: 'pantau' },
  { title: 'Riwayat Pelanggaran', icon: 'fi-rr-shield-exclamation', activeIcon: 'fi-sr-shield-exclamation', to: '/admin/riwayat-pelanggaran' },
  { title: 'Daftar Nilai', icon: 'fi-rr-assept-document', activeIcon: 'fi-sr-aspept-document', to: '/admin/daftar-nilai' },
  { title: 'Santri & Guru', icon: 'fi-rr-user', activeIcon: 'fi-sr-user', to: '/admin/daftar-siswa', badgeKey: 'santri' },
  { title: 'Akun & Role', icon: 'fi-rr-users', activeIcon: 'fi-sr-users', to: '/admin/user', roles: ['super_admin', 'admin'], badgeKey: 'akun' },
  { title: 'Data Master', icon: 'fi-rr-database', activeIcon: 'fi-sr-database', to: '/admin/data-master', roles: ['super_admin', 'admin'] },
  { title: 'Log Aktivitas', icon: 'fi-rr-time-past', activeIcon: 'fi-sr-time-past', to: '/admin/log-aktivitas', roles: ['super_admin'] },
]

// Angka pada menu = jumlah hal yang menunggu tindakan di halaman tersebut
const badgeFor = (key, s) => {
  if (!s) return null
  const map = {
    ujian: { value: s.perlu_koreksi, label: 'jawaban perlu dikoreksi' },
    pantau: { value: s.ujian_berlangsung, label: 'ujian sedang berlangsung', tone: 'info' },
    santri: { value: s.santri_suspend, label: 'santri tersuspend' },
    akun: { value: s.reset_password, label: 'permintaan reset password' },
  }
  const b = map[key]
  return b && b.value > 0 ? b : null
}

function AdminLayout() {
  const role = useCBTStore((state) => state.userData?.role)
  const summary = useAdminSummary()
  const links = adminNavigationLinks
    .filter((link) => !link.roles || link.roles.includes(role))
    .map((link) => ({ ...link, badge: link.badgeKey ? badgeFor(link.badgeKey, summary) : null }))
  return <ThemeLayout navLinks={links} />
}

function ThemeAdmin() {
  return (
    <AdminSummaryProvider>
      <AdminLayout />
    </AdminSummaryProvider>
  )
}

export default ThemeAdmin

import { ThemeLayout } from '../Theme'
import { useCBTStore } from '../../data/store/useCBTStore'

const adminNavigationLinks = [
  { title: 'Dashboard', icon: 'fi-rr-house-blank', activeIcon: 'fi-sr-house-blank', to: '/admin', end: true },
  { title: 'Daftar Siswa', icon: 'fi-rr-user', activeIcon: 'fi-sr-user', to: '/admin/daftar-siswa' },
  { title: 'Daftar Ujian', icon: 'fi-rr-clipboard', activeIcon: 'fi-sr-clipboard', to: '/admin/daftar-ujian' },
  { title: 'Daftar Nilai', icon: 'fi-rr-assept-document', activeIcon: 'fi-sr-aspept-document', to: '/admin/daftar-nilai' },
  { title: 'User & Role', icon: 'fi-rr-users', activeIcon: 'fi-sr-users', to: '/admin/user' },
  { title: 'Data Master', icon: 'fi-rr-database', activeIcon: 'fi-sr-database', to: '/admin/data-master' },
  { title: 'Log Aktivitas', icon: 'fi-rr-time-past', activeIcon: 'fi-sr-time-past', to: '/admin/log-aktivitas', superAdminOnly: true },
]

function ThemeAdmin() {
  const isSuperAdmin = useCBTStore((state) => state.userData?.role === 'super_admin')
  const links = adminNavigationLinks.filter((link) => !link.superAdminOnly || isSuperAdmin)
  return <ThemeLayout navLinks={links} />
}

export default ThemeAdmin

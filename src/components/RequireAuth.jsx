import { useEffect } from 'react'
import { apiRequest } from '../api/client'
import { Navigate, Outlet, useLocation } from 'react-router'
import { useCBTStore } from '../data/store/useCBTStore'
import { isStaffRole } from '../data/roles'

function RequireAuth() {
  const isAuthenticated = useCBTStore((state) => state.isAuthenticated)
  const isAuthChecking = useCBTStore((state) => state.isAuthChecking)
  const userData = useCBTStore((state) => state.userData)
  const checkAuth = useCBTStore((state) => state.checkAuth)
  const location = useLocation()

  // Satu ping status online + penjaga sesi tiap 30 detik (status "online" berlaku 90 detik,
  // dan server hanya mencatat aktivitas paling cepat tiap 30 detik). Ping lebih sering hanya
  // membebani server saat ratusan santri ujian bersamaan.
  useEffect(() => {
    const baseUrl = import.meta.env.VITE_API_BASE_URL || '/cbt-api'

    const ping = () => {
      apiRequest('/auth/me.php').catch(() => {})
    }
    const pingWhenVisible = () => {
      if (document.visibilityState === 'visible') ping()
    }

    const markOffline = () => {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(`${baseUrl}/auth/offline.php`)
      }
    }

    pingWhenVisible()
    const interval = setInterval(ping, 30000)

    document.addEventListener('visibilitychange', pingWhenVisible)
    window.addEventListener('pagehide', markOffline)
    window.addEventListener('beforeunload', markOffline)

    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', pingWhenVisible)
      window.removeEventListener('pagehide', markOffline)
      window.removeEventListener('beforeunload', markOffline)
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated) {
      checkAuth()
    }
  }, [isAuthenticated, checkAuth])

  if (isAuthChecking && !isAuthenticated) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-primary text-sm text-th-grey">
        Memverifikasi sesi...
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth" replace state={{ from: location }} />
  }

  // Password sementara/lemah: wajib diganti sebelum memakai aplikasi
  if (userData?.mustChangePassword) {
    return <Navigate to="/change-password" replace />
  }

  if (userData?.status === 'suspended' && location.pathname !== '/suspended') {
    return <Navigate to="/suspended" replace />
  }

  // Area /admin hanya untuk staf (Super Admin, Admin, Guru) sesuai role yang sedang aktif
  if (location.pathname.startsWith('/admin') && !isStaffRole(userData?.role)) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}

export default RequireAuth

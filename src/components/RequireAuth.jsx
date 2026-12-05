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

  useEffect(() => {
    const heartbeat = setInterval(() => {
      apiRequest('/auth/me.php').catch(() => {})
    }, 20000)
    return () => clearInterval(heartbeat)
  }, [])

  useEffect(() => {
    const baseUrl = import.meta.env.VITE_API_BASE_URL || '/cbt-api'

    const pingOnline = () => {
      if (document.visibilityState === 'visible') {
        apiRequest('/auth/me.php').catch(() => {})
      }
    }

    const markOffline = () => {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(`${baseUrl}/auth/offline.php`)
      }
    }

    pingOnline()
    const interval = setInterval(pingOnline, 5000)

    document.addEventListener('visibilitychange', pingOnline)
    window.addEventListener('pagehide', markOffline)
    window.addEventListener('beforeunload', markOffline)

    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', pingOnline)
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

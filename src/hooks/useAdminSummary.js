import { createContext, createElement, useContext, useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { apiRequest } from '../api/client'

const AdminSummaryContext = createContext(null)

// Satu sumber ringkasan "perlu tindakan" untuk seluruh area admin (sidebar + dashboard).
// Diperbarui saat pindah halaman & tiap menit.
export function AdminSummaryProvider({ children }) {
  const location = useLocation()
  const [summary, setSummary] = useState(null)

  useEffect(() => {
    let alive = true
    const load = () => {
      apiRequest('/admin/summary.php')
        .then((res) => { if (alive) setSummary(res.data || null) })
        .catch(() => {})
    }
    load()
    const timer = setInterval(load, 60000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [location.pathname])

  return createElement(AdminSummaryContext.Provider, { value: summary }, children)
}

export function useAdminSummary() {
  return useContext(AdminSummaryContext)
}

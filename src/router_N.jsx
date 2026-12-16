import { createBrowserRouter, Navigate } from 'react-router'
import { TransitionGate } from './context/TransitionContext'
import RequireAuth from './components/RequireAuth'
import Theme from './pages/Theme'
import Dashboard from './pages/Dashboard'
import ThemeAdmin from './pages/admin/ThemeAdmin'
import Exams from './pages/Exams'
import ExamSession from './pages/ExamSession'
import HasilUjianPage from './pages/HasilUjianPage'
import Suspended from './pages/Suspended'
import Testing from './components/atom/Testing'
import Auth from './pages/Auth'
import ChangePassword from './pages/ChangePassword'
import ForgotPassword from './pages/ForgotPassword'

// Halaman admin dimuat terpisah (lazy) agar santri tidak ikut mengunduh kodenya
const lazyPage = (load, props = {}) => async () => {
  const { default: Page } = await load()
  return { Component: () => <Page {...props} /> }
}

export const router = createBrowserRouter([
  {
    // Gate transisi global — membungkus SEMUA route (pass-through + overlay)
    element: <TransitionGate />,
    children: [
      {
        element: <RequireAuth />,
        children: [
          {
            path: '/',
            element: <Theme />,
            children: [
              { index: true, element: <Dashboard /> },
              { path: 'semua-ujian', element: <Exams /> },
              // Rekap nilai tidak lagi ditampilkan untuk santri (nilai hanya untuk guru & admin)
              { path: 'rekap-ujian', element: <Navigate to="/" replace /> },
            ],
          },
          {
            path: '/admin',
            element: <ThemeAdmin />,
            children: [
              { index: true, lazy: lazyPage(() => import('./pages/admin/DashboardAdmin')) },
              { path: 'daftar-siswa', lazy: lazyPage(() => import('./pages/admin/DataSiswa'), { mode: 'overview' }) },
              { path: 'daftar-ujian', lazy: lazyPage(() => import('./pages/admin/DaftarUjian')) },
              { path: 'daftar-ujian/:examId', lazy: lazyPage(() => import('./pages/admin/EditSoal')) },
              { path: 'daftar-ujian/:examId/koreksi', lazy: lazyPage(() => import('./pages/admin/KoreksiSoal')) },
              { path: 'pantau-ujian', lazy: lazyPage(() => import('./pages/admin/PantauUjian')) },
              { path: 'riwayat-pelanggaran', lazy: lazyPage(() => import('./pages/admin/RiwayatPelanggaran')) },
              { path: 'daftar-nilai', lazy: lazyPage(() => import('./pages/admin/DataSiswa'), { mode: 'nilai' }) },
              { path: 'user', lazy: lazyPage(() => import('./pages/admin/DataUser')) },
              { path: 'data-master', lazy: lazyPage(() => import('./pages/admin/DataMaster')) },
              { path: 'log-aktivitas', lazy: lazyPage(() => import('./pages/admin/AuditLog')) },
            ],
          },
          // Standalone / Fullscreen untuk pengerjaan ujian (tanpa sidebar)
          { path: '/ujian/:id?', element: <ExamSession /> },
          // Standalone / Fullscreen untuk countdown & hasil ujian
          { path: '/hasil', element: <HasilUjianPage /> },
        ],
      },
      { path: '/suspended', element: <Suspended /> },
      { path: '/auth', element: <Auth /> },
      { path: '/change-password', element: <ChangePassword /> },
      { path: '/lupa-password', element: <ForgotPassword /> },
      { path: '/izzam', element: <Testing /> },
    ],
  },
])
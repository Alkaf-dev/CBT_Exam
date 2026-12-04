import { createBrowserRouter } from 'react-router'
import { TransitionGate } from './context/TransitionContext'
import RequireAuth from './components/RequireAuth'
import Theme from './pages/Theme'
import Dashboard from './pages/Dashboard'
import ThemeAdmin from './pages/admin/ThemeAdmin'
import DashboardAdmin from './pages/admin/DashboardAdmin'
import DataSiswa from './pages/admin/DataSiswa'
import DataUser from './pages/admin/DataUser'
import DaftarUjian from './pages/admin/DaftarUjian'
import EditSoal from './pages/admin/EditSoal'
import Exams from './pages/Exams'
import ExamSession from './pages/ExamSession'
import HasilUjianPage from './pages/HasilUjianPage'
import RekapUjian from './pages/RekapUjian'
import Suspended from './pages/Suspended'
import Testing from './components/atom/Testing'
import Auth from './pages/Auth'
import ChangePassword from './pages/ChangePassword'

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
              { path: 'rekap-ujian', element: <RekapUjian /> },
            ],
          },
          {
            path: '/admin',
            element: <ThemeAdmin />,
            children: [
              { index: true, element: <DashboardAdmin /> },
              { path: 'daftar-siswa', element: <DataSiswa mode="overview" /> },
              { path: 'daftar-ujian', element: <DaftarUjian /> },
              { path: 'daftar-ujian/:examId', element: <EditSoal /> },
              { path: 'daftar-nilai', element: <DataSiswa mode="nilai" /> },
              { path: 'user', element: <DataUser /> },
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
      { path: '/izzam', element: <Testing /> },
    ],
  },
])
import { create } from 'zustand'
import { examsData as dummyExams } from '../dummy'
import { apiRequest } from '../../api/client'

const angkaRomawi = {
  1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V', 6: 'VI',
  7: 'VII', 8: 'VIII', 9: 'IX', 10: 'X', 11: 'XI', 12: 'XII'
}

function mapBackendUserToFrontend(user, profile = null) {
  if (!user) return null
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    roles: user.roles?.length ? user.roles : [user.role],
    primaryRole: user.primary_role || user.role,
    status: user.status,
    nama: {
      lengkap: user.nama_lengkap,
      panggilan: user.nama_panggilan || user.nama_lengkap,
    },
    avatar: user.avatar || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%23e5e7eb'/%3E%3Ccircle cx='32' cy='24' r='12' fill='%239ca3af'/%3E%3Cellipse cx='32' cy='56' rx='20' ry='14' fill='%239ca3af'/%3E%3C/svg%3E",
    nis: profile?.nis || null,
    nisn: profile?.nisn || null,
    nip: profile?.nip || null,
    kelas: profile?.kelas || null,
    class_id: profile?.class_id || null,
    student_id: profile?.student_id || null,
    teacher_id: profile?.teacher_id || null,
    total_violations: Number(profile?.total_violations || 0),
    mustChangePassword: Boolean(user.must_change_password),
  }
}
export const useCBTStore = create((set) => ({
  // --- STATE ---
  userData: null,
  isAuthenticated: false,
  isAuthChecking: true,
  examsData: dummyExams || [],
  examsAnswersData: {},
  activeExam: null,
  isPopupOpen: false,
  previewExam: null,

  // --- HELPER / UTILS ---
  labelUjian: (exam) => {
    if (!exam) return ''
    const tipe = exam.tipe || 'STS'
    const kelasRomawi = angkaRomawi[parseInt(exam.kelas)] ?? exam.kelas ?? 'XII'
    const tahun = exam.tanggal ? exam.tanggal.slice(0, 4) : '2026'
    return `${tipe}-${kelasRomawi}/${tahun}`
  },

  // --- AUTH ACTIONS (TERHUBUNG KE PHP REST API) ---
  setUserData: (data) => set({ userData: data }),
  setExamsData: (exams) => set({ examsData: exams }),

  checkAuth: async () => {
    try {
      const res = await apiRequest('/auth/me.php')
      const mapped = mapBackendUserToFrontend(res.data?.user, res.data?.profile)
      set({ userData: mapped, isAuthenticated: true, isAuthChecking: false })
      return mapped
    } catch {
      set({ userData: null, isAuthenticated: false, isAuthChecking: false })
      return null
    }
  },

  login: async (email, password) => {
    try {
      const res = await apiRequest('/auth/login.php', {
        method: 'POST',
        body: { identifier: email, password },
      })

      // Ambil detail profil lengkap (NIS/NIP/Kelas) dari /auth/me.php
      const meRes = await apiRequest('/auth/me.php')
      const mapped = mapBackendUserToFrontend(meRes.data?.user || res.data?.user, meRes.data?.profile)

      set({ userData: mapped, isAuthenticated: true, isAuthChecking: false })
      return { success: true, role: mapped.role, mustChangePassword: mapped.mustChangePassword }
    } catch (err) {
      return {
        success: false,
        suspended: Boolean(err.data?.suspended),
        message: err.message || 'Email atau password salah.',
      }
    }
  },

  logout: async () => {
    try {
      await apiRequest('/auth/logout.php', { method: 'POST' })
    } finally {
      set({ userData: null, isAuthenticated: false, activeExam: null, isPopupOpen: false })
    }
  },

  changePassword: async (currentPassword, newPassword) => {
    try {
      const res = await apiRequest('/auth/change_password.php', {
        method: 'POST',
        body: { old_password: currentPassword, new_password: newPassword },
      })
      // Muat ulang profil agar status "wajib ganti password" ikut diperbarui
      const meRes = await apiRequest('/auth/me.php')
      const mapped = mapBackendUserToFrontend(meRes.data?.user, meRes.data?.profile)
      set({ userData: mapped, isAuthenticated: true, isAuthChecking: false })
      return { success: true, role: mapped?.role, message: res.message || 'Password berhasil diubah.' }
    } catch (err) {
      return { success: false, message: err.message || 'Gagal mengubah password.' }
    }
  },

  // Ganti role aktif (untuk user yang punya beberapa role)
  switchRole: async (role) => {
    try {
      const res = await apiRequest('/auth/switch_role.php', { method: 'POST', body: { role } })
      const mapped = mapBackendUserToFrontend(res.data?.user, res.data?.profile)
      set({ userData: mapped, isAuthenticated: true })
      return { success: true, role: mapped.role, message: res.message }
    } catch (err) {
      return { success: false, message: err.message || 'Gagal mengganti role.' }
    }
  },

  // Kontrol Modal Popup Ujian
  openStartExamPopup: (exam) => set({ activeExam: exam, isPopupOpen: true }),
  closeStartExamPopup: () => set({ activeExam: null, isPopupOpen: false }),
  setPreviewExam: (exam) => set({ previewExam: exam }),
  clearPreviewExam: () => set({ previewExam: null }),

  // Simpan/Update Jawaban Soal
  saveAnswer: (examId, soalId, selectedAnswer) => set((state) => ({
    examsAnswersData: {
      ...state.examsAnswersData,
      [examId]: {
        ...(state.examsAnswersData[examId] || {}),
        [soalId]: selectedAnswer
      }
    }
  }))
}))

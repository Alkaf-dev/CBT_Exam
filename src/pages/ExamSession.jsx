import { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ExamOption, ExamOptions } from '../components/atom/ExamOption'
import { ExamInput } from '../components/atom/ExamInput'
import { ArabicKeyboard } from '../components/ArabicKeyboard'
import { ButtonUni } from '../components/atom/Button'
import { motion } from 'framer-motion'
import { useTransitionNavigate } from '../context/TransitionContext'
import { useCBTStore } from '../data/store/useCBTStore'
import { apiRequest } from '../api/client'
import {
  detectTampering,
  detectWindowAnomalies,
  isGuardActive,
  setSessionGuard,
} from '../utils/antiCheat'

const mapSoal = (soal) => ({
  id: soal.id,
  type:
    soal.tipe === 'isian'
      ? 'isian-singkat'
      : soal.tipe === 'esai'
        ? 'essay'
        : soal.tipe,
  poin: soal.poin,
  pertanyaan: soal.pertanyaan,
  gambar: soal.gambar || undefined,
  opsi: soal.opsi?.length ? soal.opsi : undefined,
  opsi_ids: soal.opsi_ids || [],
})

const kelasRomawi = { 10: 'X', 11: 'XI', 12: 'XII' }


// Santri tidak menyentuh layar selama ini lalu halaman ujian tidak terlihat → dicatat "kemungkinan layar mati"
const LAYAR_MATI_DETIK = 15

// Keterangan tambahan untuk catatan pelanggaran: jeda sejak sentuhan terakhir, jenis perangkat, baterai
function konteksPerangkat(lastInteract, battery) {
  const parts = [`terakhir disentuh ${Math.max(0, Math.round((Date.now() - lastInteract) / 1000))} detik sebelumnya`]
  const mobile = navigator.userAgentData?.mobile ?? /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent)
  parts.push(mobile ? 'HP/tablet' : 'laptop/PC')
  if (battery && typeof battery.level === 'number') {
    parts.push(`baterai ${Math.round(battery.level * 100)}%${battery.charging ? ', sedang dicas' : ', tidak dicas'}`)
  }
  return parts.join(' · ')
}

export default function ExamSession() {
  const navigate = useNavigate()
  const transitionNavigate = useTransitionNavigate()
  const { id } = useParams()
  const previewExam = useCBTStore((state) => state.previewExam)
  const userData = useCBTStore((state) => state.userData)
  const labelUjian = useCBTStore((state) => state.labelUjian)

  const isAdminPreview = id === 'preview'
  // Tombol simulasi putus koneksi hanya untuk pengembangan (npm run dev)
  const isTestMode = import.meta.env.DEV
  const [dbExam, setDbExam] = useState(null)
  const [dbQuestions, setDbQuestions] = useState([])
  const [sessionId, setSessionId] = useState(null)
  const [loadingExam, setLoadingExam] = useState(!isAdminPreview)

  const exam = isAdminPreview ? previewExam : dbExam
  const questions = isAdminPreview
    ? (previewExam?.soal?.length ? previewExam.soal.map(mapSoal) : [])
    : dbQuestions

  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers] = useState({})
  // Keyboard Arab di layar untuk soal isian/esai (tetap terbuka saat pindah soal)
  const [showArabicKb, setShowArabicKb] = useState(false)
  const answerInputRef = useRef(null)
  // Jeda simpan jawaban teks ke server (per soal) agar tidak satu request per ketikan
  const textSyncTimers = useRef({})
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [showUnansweredReminder, setShowUnansweredReminder] = useState(false)
  // Pesan gagal submit ditampilkan DI DALAM halaman (bukan alert): alert() membuat browser keluar
  // dari layar penuh, yang lalu terdeteksi sebagai pelanggaran dan men-suspend santri.
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [phase, setPhase] = useState('prepare')
  const [timeLeft, setTimeLeft] = useState(3600)
  const [isFullscreenConfirmed, setIsFullscreenConfirmed] = useState(false)
  const [fsBlockReason, setFsBlockReason] = useState('')
  const [isOffline, setIsOffline] = useState(!navigator.onLine)
  const [isSyncing, setIsSyncing] = useState(false)
  const isPunishingRef = useRef(false)
  // Untuk catatan pelanggaran yang lebih rinci: kapan santri terakhir menyentuh layar / mengetik,
  // dan info baterai (jika browser mendukung)
  const lastInteractRef = useRef(0)
  const batteryRef = useRef(null)
  // true selama/sesudah submit: pengawas tidak boleh menghukum ujian yang sedang/sudah dikirim
  const isSubmittingRef = useRef(false)
  // true sejak santri menekan Submit sampai memilih "Kembali ke Soal". Selama itu pelanggaran
  // tidak men-suspend (mis. santri pindah aplikasi untuk membetulkan WiFi saat kirim gagal);
  // sebagai gantinya santri tidak boleh kembali mengubah jawaban, hanya bisa Kirim Ulang.
  const submitPendingRef = useRef(false)
  const [submitLocked, setSubmitLocked] = useState(false)
  const localBackupKey = `cbt_backup_exam_${id}_user_${userData?.id || 'guest'}`

  const saveLocalBackup = (nextAnswers, activeSessId = sessionId) => {
    if (isAdminPreview || !activeSessId) return
    try {
      localStorage.setItem(
        localBackupKey,
        JSON.stringify({
          session_id: Number(activeSessId),
          answers: nextAnswers,
        })
      )
    } catch {
      // ignore storage error
    }
  }

  const getLocalBackup = (expectedSessId = sessionId) => {
    try {
      const raw = localStorage.getItem(localBackupKey)
      if (!raw) return {}
      const parsed = JSON.parse(raw)
      if (!parsed || Number(parsed.session_id) !== Number(expectedSessId)) {
        localStorage.removeItem(localBackupKey)
        return {}
      }
      return parsed.answers || {}
    } catch {
      return {}
    }
  }

  const clearLocalBackup = () => {
    try {
      localStorage.removeItem(localBackupKey)
    } catch {
      // ignore storage error
    }
  }

  const handleConnectionLost = () => {
    if (isAdminPreview || isPunishingRef.current) return
    isPunishingRef.current = true
    if (sessionId) {
      localStorage.setItem(`cbt_wifi_recovery_sess_${sessionId}`, '1')
    }
    sessionStorage.setItem(
      'cbt_offline_notice',
      'Koneksi internet terputus. Jawaban Anda sudah diamankan otomatis—silakan masuk kembali ke ujian saat koneksi stabil.'
    )
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {})
    }
    navigate('/', { replace: true })
  }

  // Ubah jawaban di layar (indeks opsi / teks) menjadi format yang disimpan server
  const buildAnswerPayload = (q, optionValue) => {
    let selectedOptionIds = null
    let answerText = null

    if (q.type === 'pg' && typeof optionValue === 'number') {
      const oid = q.opsi_ids?.[optionValue]
      selectedOptionIds = oid ? [oid] : []
    } else if (q.type === 'pg-kompleks' && Array.isArray(optionValue)) {
      selectedOptionIds = optionValue.map((idx) => q.opsi_ids?.[idx]).filter(Boolean)
    } else {
      answerText = String(optionValue ?? '')
    }
    return { question_id: q.id, selected_option_ids: selectedOptionIds, answer_text: answerText }
  }

  const syncSingleAnswerToServer = (q, optionValue, activeSessId) => {
    if (isOffline) return Promise.reject(new Error('Offline simulation'))
    if (!activeSessId || !q) return Promise.resolve()
    return apiRequest('/sessions/save_answer.php', {
      method: 'POST',
      body: { session_id: activeSessId, ...buildAnswerPayload(q, optionValue) },
    })
  }

  // Sesi login hilang di tengah ujian (bukan pelanggaran): matikan pengawas, simpan jawaban
  // di perangkat, lalu minta santri login lagi dan melanjutkan ujian.
  const handleSessionExpired = () => {
    if (isPunishingRef.current) return
    isPunishingRef.current = true
    setSessionGuard(false)
    saveLocalBackup(answers)
    // Tanda agar backup lokal (termasuk esai yang belum sempat tersimpan) dipulihkan & dikirim ulang
    if (sessionId) localStorage.setItem(`cbt_wifi_recovery_sess_${sessionId}`, '1')
    sessionStorage.setItem(
      'cbt_offline_notice',
      'Sesi login Anda sempat berakhir. Jawaban Anda aman tersimpan—tekan "Mulai Ujian" pada ujian yang sama untuk melanjutkan dan mengirim jawaban.'
    )
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {})
    }
    useCBTStore.setState({ isAuthenticated: false })
    navigate('/auth', { replace: true })
  }

  // Eksekusi hukuman seketika: Submit Ujian + Suspend Akun + Lempar ke /suspended
  const triggerViolationSuspend = async (type, description) => {
    if (!isGuardActive() || isAdminPreview || !sessionId || isPunishingRef.current || isSubmittingRef.current) return
    if (submitPendingRef.current) {
      setSubmitLocked(true)
      return
    }
    isPunishingRef.current = true
    const keteranganLengkap = `${description || type} · ${konteksPerangkat(lastInteractRef.current, batteryRef.current)}`.slice(0, 250)

    try {
      const res = await apiRequest('/sessions/suspend_and_submit.php', {
        method: 'POST',
        body: { session_id: sessionId, violation_type: type, description: keteranganLengkap },
      })
      // Backup lokal sengaja TIDAK dihapus: permintaan ini tidak membawa jawaban, jadi jawaban yang
      // belum sempat terkirim hanya ada di perangkat ini dan dipulihkan saat pengawas membuka lagi.
      localStorage.removeItem(`cbt_wifi_recovery_sess_${sessionId}`)
      // Ujian ternyata sudah terkirim sebelumnya: tidak ada hukuman, langsung ke hasil
      if (res?.data?.suspended === false) {
        transitionNavigate(`/hasil?session_id=${sessionId}`)
        return
      }
    } catch {
      // Tetap arahkan ke suspended meski koneksi terganggu
    }

    // Notifikasi suspend ditampilkan TETAP dalam layar penuh (tidak keluar dulu)
    sessionStorage.setItem('cbt_suspend_reason', description || '')
    transitionNavigate('/suspended')
  }

  const requestStrictFullscreen = async () => {
    if (!isGuardActive()) {
      setIsFullscreenConfirmed(true)
      return
    }
    setFsBlockReason('')
    const tampers = detectTampering()
    if (tampers.length > 0) {
      // Ujian belum dimulai: cukup blokir dengan pesan, jangan langsung suspend akun
      setFsBlockReason(
        'Terdeteksi ekstensi browser yang mengubah halaman (misalnya Grammarly, Google Translate, atau pemblokir iklan). Matikan ekstensi tersebut atau gunakan jendela Incognito, lalu muat ulang halaman.',
      )
      return
    }

    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen()
      }
    } catch {
      setFsBlockReason('Browser menolak mode layar penuh otomatis. Klik tombol di bawah untuk memulai ujian dalam layar penuh.')
      return
    }

    // Jendela butuh waktu untuk membesar setelah masuk layar penuh: verifikasi beberapa kali (maks ~2,5 detik)
    let percobaan = 0
    const verifikasi = () => {
      const anomalies = detectWindowAnomalies({ requireFullscreen: true })
      if (anomalies.length === 0) {
        setIsFullscreenConfirmed(true)
      } else if (++percobaan < 8) {
        setTimeout(verifikasi, 300)
      } else {
        setFsBlockReason(
          'Mode layar penuh gagal diverifikasi (pastikan ekstensi Fullscreen Blocker mati, DevTools tertutup, dan jendela tidak di-split screen).'
        )
      }
    }
    setTimeout(verifikasi, 300)
  }

  // Coba masuk fullscreen otomatis begitu layar persiapan selesai
  useEffect(() => {
    if (!isAdminPreview && phase === 'ready' && !isFullscreenConfirmed) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      requestStrictFullscreen()
    }
     
  }, [phase, isAdminPreview, isFullscreenConfirmed])

  // Pengawas aktif setelah santri berada di dalam mode Fullscreen
  useEffect(() => {
    if (isAdminPreview || phase !== 'ready' || !isFullscreenConfirmed || !sessionId) return

    const callbacks = {
      onBackgroundDetected: (msg) => {
        triggerViolationSuspend('ALWAYS_ACTIVE_BYPASS', msg)
      },
      onViolation: (type, desc) => {
        triggerViolationSuspend(type, desc)
      },
    }
    setSessionGuard(true, callbacks)

    const onFullscreenChange = () => {
      if (!isGuardActive()) return
      if (!document.fullscreenElement) {
        triggerViolationSuspend('EXIT_FULLSCREEN', 'Santri keluar dari mode layar penuh saat ujian berlangsung')
      }
    }
    const onVisibilityOrBlur = () => {
      if (!isGuardActive()) return
      if (document.hidden) {
        // Browser tidak memberi tahu PENYEBAB halaman tidak terlihat. Perkiraan: bila santri sudah
        // lama tidak menyentuh layar, kemungkinan besar layar mati sendiri (batas waktu layar HP
        // paling cepat ±15 detik). Hukuman tetap sama; hanya catatannya yang dibedakan.
        const diamDetik = (Date.now() - lastInteractRef.current) / 1000
        if (diamDetik >= LAYAR_MATI_DETIK) {
          triggerViolationSuspend('SCREEN_OFF_LIKELY', 'Kemungkinan layar mati otomatis (lama tidak disentuh sebelum halaman ujian tidak terlihat)')
        } else {
          triggerViolationSuspend('TAB_SWITCH', 'Halaman ujian tidak terlihat: pindah aplikasi/tab, menekan tombol power, atau membuka notifikasi')
        }
      }
    }
    const tandaiInteraksi = () => {
      lastInteractRef.current = Date.now()
    }
    lastInteractRef.current = Date.now()
    const EVENT_INTERAKSI = ['pointerdown', 'touchstart', 'keydown', 'wheel', 'scroll']
    EVENT_INTERAKSI.forEach((ev) => window.addEventListener(ev, tandaiInteraksi, { capture: true, passive: true }))
    // BatteryManager selalu diperbarui browser, jadi cukup diambil sekali
    if (!batteryRef.current && typeof navigator.getBattery === 'function') {
      navigator.getBattery().then((b) => { batteryRef.current = b }).catch(() => {})
    }

    let anomaliBeruntun = 0
    const guardInterval = setInterval(() => {
      if (!isGuardActive()) return
      const tampers = detectTampering()
      if (tampers.length > 0) {
        const msg = tampers.at(0) || 'TAMPER'
        triggerViolationSuspend(msg.split(':').at(0), msg)
        return
      }
      const anomalies = detectWindowAnomalies({ requireFullscreen: true })
      // Harus terdeteksi 2x berturut-turut (±4 detik) agar gangguan sesaat tidak langsung menangguhkan akun
      anomaliBeruntun = anomalies.length > 0 ? anomaliBeruntun + 1 : 0
      if (anomaliBeruntun >= 2) {
        const msg = anomalies.at(0) || 'ANOMALY'
        triggerViolationSuspend(msg.split(':').at(0), msg)
      }
    }, 2000)

    document.addEventListener('fullscreenchange', onFullscreenChange)
    document.addEventListener('visibilitychange', onVisibilityOrBlur)
    window.addEventListener('blur', onVisibilityOrBlur)

    return () => {
      setSessionGuard(false)
      clearInterval(guardInterval)
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      document.removeEventListener('visibilitychange', onVisibilityOrBlur)
      window.removeEventListener('blur', onVisibilityOrBlur)
      EVENT_INTERAKSI.forEach((ev) => window.removeEventListener(ev, tandaiInteraksi, { capture: true }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, isFullscreenConfirmed, sessionId, isAdminPreview])

  // Pantau koneksi internet & auto-sync jawaban tertunda saat kembali online
  useEffect(() => {
    if (isAdminPreview) return

    const syncAllPending = async () => {
      if (!sessionId || questions.length === 0) return
      const cached = getLocalBackup()
      const entries = Object.entries(cached)
      if (entries.length === 0) return

      setIsSyncing(true)
      try {
        await Promise.all(
          entries.map(([qId, val]) => {
            const q = questions.find((item) => String(item.id) === String(qId))
            return q ? syncSingleAnswerToServer(q, val, sessionId) : Promise.resolve()
          })
        )
      } catch {
        // Akan dicoba ulang pada siklus berikutnya jika masih tidak stabil
      } finally {
        setIsSyncing(false)
      }
    }

    const handleOffline = () => {
      setIsOffline(true)
      handleConnectionLost()
    }
    const handleOnline = () => {
      setIsOffline(false)
      syncAllPending()
    }


    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, questions, isAdminPreview])

  useEffect(() => {
    if (isAdminPreview) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTimeLeft((previewExam?.durasi ?? 60) * 60)
      return
    }
    let active = true
    async function initExam() {
      try {
        const [resExams, resSoal, resSess] = await Promise.all([
          apiRequest('/exams/manage.php'),
          apiRequest(`/exams/questions.php?exam_id=${id}`),
          apiRequest('/sessions/start.php', { method: 'POST', body: { exam_id: Number(id) } }),
        ])
        if (!active) return
        const foundExam = (resExams.data || []).find((e) => Number(e.id) === Number(id))
        if (foundExam?.session_status === 'submitted' || resSess.data?.status === 'submitted') {
          transitionNavigate('/suspended')
          return
        }
        const mappedSoal = (resSoal.data || []).map(mapSoal)

        // Pulihkan jawaban dari server & gabungkan dengan backup lokal jika ada yang belum terkirim
        const restored = {}
        const saved = resSess.data?.saved_answers || {}
        mappedSoal.forEach((q) => {
          const s = saved[q.id]
          if (!s) return
          if (q.type === 'pg' && s.selected_option_ids?.length > 0) {
            const idx = q.opsi_ids.indexOf(Number(s.selected_option_ids[0]))
            if (idx >= 0) restored[q.id] = idx
          } else if (q.type === 'pg-kompleks' && Array.isArray(s.selected_option_ids)) {
            restored[q.id] = s.selected_option_ids
              .map((oid) => q.opsi_ids.indexOf(Number(oid)))
              .filter((idx) => idx >= 0)
          } else if (s.answer_text) {
            restored[q.id] = s.answer_text
          }
        })

        const activeSessId = resSess.data?.session_id || null
        // Backup lokal untuk sesi yang SAMA selalu dipulihkan: jawaban yang belum sempat terkirim
        // (server/CDN sibuk, halaman ditutup, sesi login habis) tidak hilang saat ujian dibuka lagi.
        // getLocalBackup menolak backup milik sesi lain, dan backup di perangkat ini selalu
        // sama atau lebih baru daripada yang sudah diterima server dari perangkat ini.
        const localCached = activeSessId ? getLocalBackup(activeSessId) : {}
        if (activeSessId) localStorage.removeItem(`cbt_wifi_recovery_sess_${activeSessId}`)

        const mergedAnswers = { ...restored, ...localCached }
        if (activeSessId && Object.keys(mergedAnswers).length > 0) {
          saveLocalBackup(mergedAnswers, activeSessId)
        }

        // Kirim ulang jawaban lokal yang tertunda akibat Wi-Fi terputus
        if (activeSessId && Object.keys(localCached).length > 0) {
          Object.entries(localCached).forEach(([qId, val]) => {
            const q = mappedSoal.find((item) => String(item.id) === String(qId))
            if (q) syncSingleAnswerToServer(q, val, activeSessId).catch(() => {})
          })
        }

        setDbExam(foundExam ? { ...foundExam, kelas: userData?.kelas || 'XII' } : null)
        setDbQuestions(mappedSoal)
        setSessionId(activeSessId)
        setTimeLeft(resSess.data?.remaining_seconds ?? ((foundExam?.durasi ?? 60) * 60))
        setAnswers(mergedAnswers)
      } catch (err) {
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {})
        }
        alert(err.message || 'Gagal memulai sesi ujian.')
        navigate('/')
      } finally {
        if (active) setLoadingExam(false)
      }
    }
    initExam()
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isAdminPreview])


  useEffect(() => {
    if (loadingExam) return
    if (phase === 'prepare') {
      const t = setTimeout(() => setPhase('reveal'), 2000)
      return () => clearTimeout(t)
    }
    if (phase === 'reveal') {
      const t = setTimeout(() => setPhase('ready'), 1200)
      return () => clearTimeout(t)
    }
  }, [phase, loadingExam])

  // Timer baru berjalan setelah layar persiapan selesai
  useEffect(() => {
    if (phase !== 'ready') return
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [phase])

  // Sinkronkan sisa waktu dengan server tiap 30 detik (tambahan waktu dari pengawas langsung terlihat)
  useEffect(() => {
    if (phase !== 'ready' || isAdminPreview || !sessionId) return
    const sync = setInterval(() => {
      apiRequest(`/sessions/time.php?session_id=${sessionId}`)
        .then((res) => {
          const sisa = Number(res.data?.remaining_seconds)
          if (res.data?.status === 'in_progress' && Number.isFinite(sisa)) setTimeLeft(sisa)
        })
        .catch(() => {})
    }, 30000)
    return () => clearInterval(sync)
  }, [phase, isAdminPreview, sessionId])

  const formatMinute = (seconds) => {
    const m = Math.floor(seconds / 60)
    return String(m).padStart(2, '0')
  }
  const formatSeconds = (seconds) => {
    const s = seconds % 60
    return String(s).padStart(2, '0')
  }
  const activeQuestion = questions[currentIndex]
  // Helper untuk mengecek apakah soal sudah dijawab
  const isAnswered = (qId) => {
    const ans = answers[qId]
    if (ans === undefined || ans === null) return false
    if (typeof ans === 'string' && ans.trim() === '') return false
    if (Array.isArray(ans) && ans.length === 0) return false
    return true
  }
  // Nomor soal (1-based) yang belum dijawab
  const unansweredNumbers = questions.reduce((list, q, idx) => (isAnswered(q.id) ? list : [...list, idx + 1]), [])

  // Handler Menyimpan Jawaban
  // Handler Menyimpan Jawaban + Autosave Real-time ke MySQL
  // Handler Menyimpan Jawaban + Backup Lokal + Autosave Real-time ke MySQL
  const handleSelectOption = (qId, optionValue) => {
    setAnswers((prev) => {
      const updated = { ...prev, [qId]: optionValue }
      saveLocalBackup(updated)
      return updated
    })

    if (isAdminPreview || !sessionId) return
    const q = questions.find((item) => item.id === qId)
    if (!q) return

    // Jawaban teks (isian/esai) disimpan setelah santri berhenti mengetik sejenak;
    // tetap aman karena backup lokal langsung tersimpan dan submit mengirim semua jawaban.
    if (typeof optionValue === 'string') {
      clearTimeout(textSyncTimers.current[qId])
      textSyncTimers.current[qId] = setTimeout(() => {
        delete textSyncTimers.current[qId]
        syncSingleAnswerToServer(q, optionValue, sessionId).catch(() => {})
      }, 1000)
      return
    }
    syncSingleAnswerToServer(q, optionValue, sessionId).catch(() => {})
  }


  // Submit → Pastikan semua jawaban tersinkron, lalu Auto-Grade ke MySQL
  const handleFinishExam = async () => {
    if (isAdminPreview) {
      transitionNavigate(`/admin/daftar-ujian/${exam.adminExamId}`)
      return
    }
    if (!sessionId || isSubmittingRef.current) return
    // Semua soal wajib dijawab sebelum submit (kecuali waktu sudah habis)
    if (unansweredNumbers.length > 0 && timeLeft > 0) {
      setShowUnansweredReminder(true)
      return
    }
    if (!navigator.onLine) {
      setSubmitError('Koneksi internet sedang terputus. Tunggu hingga koneksi kembali stabil, lalu tekan Kirim Ulang.')
      return
    }

    isSubmittingRef.current = true
    submitPendingRef.current = true
    setSubmitError('')
    setIsSubmitting(true)
    // Simpan tertunda tidak diperlukan lagi: semua jawaban ikut dikirim bersama submit
    Object.values(textSyncTimers.current).forEach(clearTimeout)
    textSyncTimers.current = {}
    try {
      // Semua jawaban dikirim dalam SATU request bersama submit (bukan satu request per soal),
      // agar submit serentak satu kelas tidak menghabiskan batas koneksi database hosting.
      const finalAnswers = Object.entries(answers)
        .map(([qId, val]) => {
          const q = questions.find((item) => String(item.id) === String(qId))
          return q ? buildAnswerPayload(q, val) : null
        })
        .filter(Boolean)
      // Saat satu kelas submit bersamaan server bisa sibuk sesaat: coba ulang otomatis
      // (aman: server hanya menilai ulang sesi yang sama)
      const JEDA_ULANG = [0, 2000, 5000]
      let lastErr = null
      for (const jeda of JEDA_ULANG) {
        if (jeda) await new Promise((r) => setTimeout(r, jeda))
        try {
          await apiRequest('/sessions/submit.php', {
            method: 'POST',
            body: { session_id: sessionId, answers: finalAnswers },
            timeoutMs: 45000,
          })
          lastErr = null
          break
        } catch (e) {
          lastErr = e
          // Kesalahan yang pasti (bukan server sibuk/koneksi) tidak perlu diulang
          if (e?.status && e.status < 500 && e.status !== 429 && e.status !== 408 && !e.invalidResponse) break
        }
      }
      if (lastErr) throw lastErr
      // Ujian selesai: matikan pengawas agar pindah halaman / keluar fullscreen nanti
      // tidak dianggap pelanggaran yang men-suspend akun.
      setSessionGuard(false)
      clearLocalBackup()
      localStorage.removeItem(`cbt_wifi_recovery_sess_${sessionId}`)
      // Tetap layar penuh selama countdown; halaman hasil yang keluar dari fullscreen setelah selesai
      transitionNavigate(`/hasil?session_id=${sessionId}&animate=1`)
    } catch (err) {
      isSubmittingRef.current = false
      setIsSubmitting(false)
      if (err?.status === 401) {
        handleSessionExpired()
        return
      }
      setSubmitError(err.message || 'Gagal mengirim ujian karena koneksi tidak stabil.')
    }
  }

  // Waktu habis → jawaban dikirim otomatis tanpa menunggu santri menekan tombol.
  // Kirim gagal (sinyal/server sibuk) → dicoba lagi otomatis tiap 10 detik. Jika perangkat mati /
  // tab ditutup, server tetap mengirim & menilai sesi ini otomatis beberapa menit kemudian.
  useEffect(() => {
    if (isAdminPreview || phase !== 'ready' || !sessionId || isOffline || timeLeft > 0 || submitError) return
    const t = setTimeout(() => handleFinishExam(), 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, phase, sessionId, isOffline, submitError, isAdminPreview])

  // Kirim ulang otomatis (sengaja tidak bergantung pada timeLeft, yang berubah tiap detik
  // dan akan terus mereset jeda ini)
  useEffect(() => {
    if (isAdminPreview || phase !== 'ready' || !sessionId || isOffline || !submitError) return
    const t = setTimeout(() => handleFinishExam(), 10000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, sessionId, isOffline, submitError, isAdminPreview])

  // Ref container pagination (scroll wheel → horizontal)
  const paginationRef = useRef(null)

  // Scroll pagination container ke nomor soal tertentu (center)
  const scrollToQuestion = (idx) => {
    const el = paginationRef.current
    const child = el?.children[idx]
    if (!el || !child) return

    const elRect = el.getBoundingClientRect()
    const childRect = child.getBoundingClientRect()

    const target =
      el.scrollLeft + (childRect.left - elRect.left) - (el.clientWidth - childRect.width) / 2

    el.scrollTo({ left: Math.max(0, target), behavior: 'smooth' })
  }

  // Auto-scroll mengikuti nomor aktif (modal, prev/next, klik nomor)
  useEffect(() => {
    scrollToQuestion(currentIndex)
  }, [currentIndex])

  useEffect(() => {
    const el = paginationRef.current
    if (!el) return

    const onWheel = (e) => {
      // Kalau kontennya muat (tidak bisa discroll), biarkan halaman scroll normal
      if (el.scrollWidth <= el.clientWidth) return

      // Trackpad yang sudah kirim deltaX → biarkan browser handle native
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return

      e.preventDefault()
      el.scrollLeft += e.deltaY
    }

    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // Guard: ujian tidak ditemukan / soal belum diisi (mis. ujian draft)
  if (!exam || questions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4 select-none">
        <p className="font-medium text-th-grey">Soal ujian belum tersedia.</p>
        <ButtonUni onClick={() => navigate(-1)}>Kembali</ButtonUni>
      </div>
    )
  }

  // Tombol buka/tutup keyboard Arab di bawah kolom jawaban isian & esai
  const arabicKeyboardToggle = (
    <div className="mt-2 flex justify-end">
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setShowArabicKb((v) => !v)}
        aria-pressed={showArabicKb}
        className={`flex h-9 cursor-pointer items-center gap-2 rounded-xl border-[1.2px] px-3 text-sm transition-colors ${
          showArabicKb ? 'border-th-blue-dark bg-th-blue text-th-blue-darker' : 'border-line bg-primary text-th-grey hover:bg-page'
        }`}
      >
        <i className="fi fi-rr-keyboard -mb-1" aria-hidden="true" />
        {showArabicKb ? 'Tutup Keyboard Arab' : 'Keyboard Arab'} <span lang="ar" className="text-base">ع</span>
      </button>
    </div>
  )

  return (
    <div className="min-h-screen w-[70%] mx-auto bg-page text-ink flex flex-col items-center justify-between py-6 md:p-6 font-sans select-none h-full">
      {/* Konten ujian — baru dirender saat overlay mulai membuka */}
      {(phase === 'reveal' || phase === 'ready') && (
        <>
          {/* 1. TOP HEADER BAR */}
          <header className="w-[90%] flex items-center justify-center gap-13 py-2">
            {/* Tombol Lihat Semua Soal */}
            <ButtonUni
              onClick={() => setIsModalOpen(true)}
              className="bg-th-rose text-th-rose-darker border-[1.2px] border-th-rose-dark text-base font-semibold"
            >
              Lihat Semua Soal
            </ButtonUni>

            {/* Timer Box */}
            <span className="flex items-center gap-2">
              <span className="flex items-center justify-center text-2xl font-light size-12 text-th-grey">
                {formatMinute(timeLeft)}
              </span>
              <span className="text-2xl text-th-offgrey">:</span>
              <span className="flex items-center justify-center text-2xl font-light size-12 text-th-grey">
                {formatSeconds(timeLeft)}
              </span>
            </span>

            {/* Tombol Selesai Ujian */}
            <ButtonUni
              onClick={handleFinishExam}
              aria-describedby={!isAdminPreview && unansweredNumbers.length > 0 ? 'pengingat-soal-kosong' : undefined}
              className={`border-[1.2px] text-base font-semibold ${
                !isAdminPreview && unansweredNumbers.length > 0 && timeLeft > 0
                  ? 'border-line bg-primary text-th-grey'
                  : 'border-th-blue-dark'
              }`}
            >
              {isAdminPreview ? 'Kembali ke Admin' : 'Submit Ujian'}
            </ButtonUni>
          </header>

          {/* Pengingat soal yang belum dijawab */}
          {!isAdminPreview && unansweredNumbers.length > 0 && (
            <p id="pengingat-soal-kosong" role="status" className="mt-1 rounded-lg bg-th-rose/20 px-3 py-1 text-xs font-medium text-th-rose-darker">
              <i className="fi fi-rr-info mr-1.5" aria-hidden="true" />
              {unansweredNumbers.length} soal belum dijawab. Jawab semua soal untuk bisa submit.
            </p>
          )}

          {(isOffline || isSyncing) && (
            <div
              className={`mt-2 rounded-xl border px-4 py-2 text-xs font-medium ${
                isOffline
                  ? 'border-th-rose-dark bg-th-rose/20 text-th-rose-darker'
                  : 'border-th-blue-dark bg-th-blue/20 text-th-blue-darker'
              }`}
            >
              {isOffline
                ? 'Koneksi terputus — Jawaban tetap tersimpan otomatis di perangkat ini. Jangan tutup tab sampai koneksi kembali.'
                : 'Menyinkronkan jawaban tersimpan ke server...'}
            </div>
          )}

          {/* 2. MAIN AREA CONTEXT / QUESTION BOX */}
          <main className="flex flex-col items-center w-full py-6 mx-auto max-h-full overflow-y-auto my-auto">
            {/* Category & Points Label */}
            <div className="mb-4 text-center">
              <p className="text-sm tracking-wide text-th-grey">
                {activeQuestion.type === 'pg' && 'Pilihan Ganda'}
                {activeQuestion.type === 'pg-kompleks' && 'PG Kompleks'}
                {activeQuestion.type === 'isian-singkat' && 'Isian Singkat'}
                {activeQuestion.type === 'essay' && 'Esai'} • {activeQuestion.poin} Poin
              </p>
            </div>

            {/* Render Gambar (Jika ada) */}
            {activeQuestion.gambar && (
              <div className="w-full max-w-md mb-4 overflow-hidden rounded-2xl">
                <img src={activeQuestion.gambar} alt="Soal Visual" className="object-cover w-full h-48" />
              </div>
            )}

            {/* Question Text */}
            <h2 className="max-w-xl mb-12 text-lg font-medium leading-relaxed text-center text-ink">
              {activeQuestion.pertanyaan}
            </h2>

            {/* 3. INPUT / OPTIONS AREA BASED ON TYPE */}
            <div className="w-full">
              {/* TIPE 1 & 2: PG & PG Gambar (2x2 Grid Layout) */}
              {activeQuestion.type === 'pg' && (
                <ExamOptions
                  value={answers[activeQuestion.id] ?? null}
                  onChange={(idx) => handleSelectOption(activeQuestion.id, idx)}
                  className="grid grid-cols-1 gap-2 md:grid-cols-2"
                >
                  {activeQuestion.opsi.map((opsiTeks, idx) => (
                    <ExamOption key={idx}>{opsiTeks}</ExamOption>
                  ))}
                </ExamOptions>
              )}

              {/* TIPE 3: PG Kompleks (Vertical List Multiple Select) */}
              {activeQuestion.type === 'pg-kompleks' && (
                <ExamOptions
                  multiple
                  numbered
                  value={answers[activeQuestion.id] ?? []}
                  onChange={(selectedArr) => handleSelectOption(activeQuestion.id, selectedArr)}
                  className="flex flex-col gap-2"
                >
                  {activeQuestion.opsi.map((opsiTeks, idx) => (
                    <ExamOption key={idx}>{opsiTeks}</ExamOption>
                  ))}
                </ExamOptions>
              )}

              {/* TIPE 4: Isian Singkat */}
              {activeQuestion.type === 'isian-singkat' && (
                <div className="w-full">
                  <ExamInput
                    key={activeQuestion.id}
                    inputRef={answerInputRef}
                    multiline={false}
                    value={answers[activeQuestion.id] || ''}
                    onChange={(val) => handleSelectOption(activeQuestion.id, val)}
                    placeholder="Tuliskan jawaban singkat..."
                    className="text-center"
                  />
                  {arabicKeyboardToggle}
                  {showArabicKb && (
                    <ArabicKeyboard
                      className="mt-2"
                      inputRef={answerInputRef}
                      multiline={false}
                      value={answers[activeQuestion.id] || ''}
                      onChange={(val) => handleSelectOption(activeQuestion.id, val)}
                    />
                  )}
                </div>
              )}

              {/* TIPE 5: Esai */}
              {activeQuestion.type === 'essay' && (
                <div className="w-full">
                  <ExamInput
                    key={activeQuestion.id}
                    inputRef={answerInputRef}
                    value={answers[activeQuestion.id] || ''}
                    onChange={(val) => handleSelectOption(activeQuestion.id, val)}
                    placeholder="Tuliskan jawaban lengkap kamu di sini..."
                  />
                  {arabicKeyboardToggle}
                  {showArabicKb && (
                    <ArabicKeyboard
                      className="mt-2"
                      inputRef={answerInputRef}
                      value={answers[activeQuestion.id] || ''}
                      onChange={(val) => handleSelectOption(activeQuestion.id, val)}
                    />
                  )}
                </div>
              )}
            </div>
          </main>

          {/* 4. FOOTER PAGINATION CONTROL */}
          <footer className="flex flex-col items-center w-full gap-2">
            <p className="text-xs text-th-grey font-medium px-4 py-1.5 bg-primary rounded-lg border-[1.2px] border-th-offgrey">
              {exam.mapel} {kelasRomawi[Number(exam.kelas)] || exam.kelas}
            </p>

            {/* Pagination Controls Row */}
            <div className="flex items-center gap-8 pb-8 overflow-x-auto shrink-0">
              {/* Button Prev */}
              <ButtonUni
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((prev) => prev - 1)}
                className="gap-1 px-4 py-2 text-sm border-[1.2px] bg-primary border-line text-th-grey hover:bg-page hover:brightness-100 shrink-0"
              >
                <i className="-mb-1 fi-rr-arrow-left"></i> Prev
              </ButtonUni>

              {/* Map Number Buttons */}
              <div ref={paginationRef} className="max-w-80.5 flex items-center gap-1.5 overflow-x-auto fade-x scrollbar-none">
                {questions.map((q, idx) => {
                  const answered = isAnswered(q.id)
                  const isActive = currentIndex === idx

                  let btnStyle = 'bg-primary border-line border-[1.2px] hover:bg-page'
                  if (answered) {
                    btnStyle = 'bg-th-blue border-th-blue-dark border-[1.2px]'
                  }

                  const activeRing = isActive ? 'border-[1.2px] border-th-blue-dark font-bold' : ''

                  return (
                    <button
                      key={q.id}
                      onClick={() => setCurrentIndex(idx)}
                      className={`size-8 rounded-lg text-lg flex items-center justify-center border transition-all cursor-pointer shrink-0 ${btnStyle} ${activeRing} ${isActive ? 'font-medium text-th-blue-darker' : answered ? 'text-th-blue-darker' : 'text-th-grey'}`}
                    >
                      {idx + 1}
                    </button>
                  )
                })}
              </div>

              {/* Button Next */}
              <ButtonUni
                disabled={currentIndex === questions.length - 1}
                onClick={() => setCurrentIndex((prev) => prev + 1)}
                className="gap-1 px-4 py-2 text-sm border-[1.2px] bg-primary border-line text-th-grey hover:bg-page hover:brightness-100 shrink-0"
              >
                Next <i className="-mb-1 fi-rr-arrow-right"></i>
              </ButtonUni>
            </div>

            {/* Copyright Text Footer */}
            <p className="text-sm font-light text-th-grey">
              CBT PTP ABU DZAR 2026 © | Rights are reserved.
            </p>
          </footer>
        </>
      )}

      {/* SEDANG MENGIRIM / GAGAL MENGIRIM — tetap di dalam layar penuh (tanpa alert) */}
      {(isSubmitting || submitError) && !isAdminPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div role="alertdialog" aria-modal="true" aria-labelledby="judul-kirim" className="w-full max-w-md rounded-2xl bg-primary p-6 text-center animate-fade-in">
            {isSubmitting ? (
              <>
                <h2 id="judul-kirim" className="text-lg font-bold text-ink">
                  {timeLeft > 0 ? 'Mengirim jawaban...' : 'Waktu habis — mengirim jawaban...'}
                </h2>
                <p className="mt-1 text-sm text-th-grey">Mohon tunggu dan jangan tutup halaman ini.</p>
              </>
            ) : (
              <>
                <h2 id="judul-kirim" className="text-lg font-bold text-ink">Jawaban belum terkirim</h2>
                <p className="mt-1 text-sm text-th-grey">{submitError}</p>
                <p className="mt-2 text-xs text-th-grey">
                  {timeLeft > 0
                    ? 'Jawaban Anda tetap tersimpan dan akan dikirim ulang otomatis dalam beberapa detik.'
                    : 'Waktu habis. Jawaban Anda tetap tersimpan dan akan dikirim ulang otomatis dalam beberapa detik.'}
                </p>
                <div className="mt-5 flex gap-2">
                  {timeLeft > 0 && !submitLocked && (
                    <ButtonUni
                      type="button"
                      onClick={() => {
                        submitPendingRef.current = false
                        setSubmitError('')
                      }}
                      className="flex-1 rounded-lg border-[1.2px] border-line bg-primary py-3 font-semibold text-th-grey"
                    >
                      Kembali ke Soal
                    </ButtonUni>
                  )}
                  <ButtonUni type="button" onClick={handleFinishExam} className="flex-[2] rounded-lg py-3 font-bold">
                    Kirim Ulang
                  </ButtonUni>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* PENGINGAT: masih ada soal kosong saat menekan Submit */}
      {showUnansweredReminder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div role="alertdialog" aria-modal="true" aria-labelledby="judul-soal-kosong" className="w-full max-w-md rounded-2xl bg-primary p-6 animate-fade-in">
            <h2 id="judul-soal-kosong" className="text-lg font-bold text-ink">Masih ada soal yang belum dijawab</h2>
            <p className="mt-1 text-sm text-th-grey">
              Ujian belum bisa dikirim. Jawab dulu {unansweredNumbers.length} soal berikut (klik nomor untuk menuju soal):
            </p>
            <div className="mt-4 grid max-h-48 grid-cols-6 gap-1.5 overflow-y-auto p-1">
              {unansweredNumbers.map((no) => (
                <button
                  key={no}
                  type="button"
                  onClick={() => {
                    setCurrentIndex(no - 1)
                    scrollToQuestion(no - 1)
                    setShowUnansweredReminder(false)
                  }}
                  className="aspect-square w-full cursor-pointer rounded-lg border-[1.2px] border-th-rose-dark bg-th-rose/20 text-base font-semibold text-th-rose-darker"
                >
                  {no}
                </button>
              ))}
            </div>
            <ButtonUni
              type="button"
              onClick={() => {
                setCurrentIndex(unansweredNumbers[0] - 1)
                scrollToQuestion(unansweredNumbers[0] - 1)
                setShowUnansweredReminder(false)
              }}
              className="mt-5 w-full rounded-lg py-3 font-bold"
            >
              Kerjakan Soal Nomor {unansweredNumbers[0]}
            </ButtonUni>
          </div>
        </div>
      )}

      {/* 5. POPUP MODAL NAVIGASI SOAL ("Lihat Semua Soal") */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 gap-6 flex flex-col items-center justify-center bg-black/40 backdrop-blur-xs">
          <div className="w-133 p-8 bg-primary rounded-2xl animate-fade-in">
            {/* Grid Soal 1..N */}
            <div className="grid grid-cols-6 gap-1 overflow-y-auto p-1">
              {questions.map((q, idx) => {
                const answered = isAnswered(q.id)
                const isActive = currentIndex === idx

                let gridStyle = 'bg-primary border-line text-th-grey'
                if (answered) {
                  gridStyle = 'bg-th-blue text-th-blue-darker border-th-blue-dark'
                }

                const activeRing = isActive ? 'border-th-blue font-bold' : ''

                return (
                  <button
                    key={q.id}
                    onClick={() => {
                      setCurrentIndex(idx)
                      scrollToQuestion(idx)
                      setIsModalOpen(false)
                    }}
                    className={`w-full aspect-square rounded-lg text-base font-semibold flex items-center justify-center transition-all cursor-pointer border-[1.2px] ${gridStyle} ${activeRing}`}
                  >
                    {idx + 1}
                  </button>
                )
              })}
            </div>
          </div>
          {/* Close Button Header */}
          <ButtonUni
            onClick={() => setIsModalOpen(false)}
            className="rounded-lg bg-th-rose px-6 py-4 text-th-rose-darker flex items-center justify-center transition-colors cursor-pointer border-[1.2px] border-th-rose-dark font-bold"
          >
            Kembali
          </ButtonUni>
        </div>
      )}

      {/* LAYAR PERSIAPAN UJIAN — menutupi proses koneksi/download dari santri */}
      {/* GERBANG WAJIB FULLSCREEN SEBELUM SOAL DITAMPILKAN */}
      {!isAdminPreview && phase === 'ready' && !isFullscreenConfirmed && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-primary p-6 text-center">
          <div className="max-w-md space-y-2">
            <h2 className="text-2xl font-bold text-ink">Mode Layar Penuh Wajib</h2>
            <p className="text-sm text-th-grey">
              Ujian ini wajib dikerjakan dalam mode layar penuh (Fullscreen). Keluar dari layar penuh, berpindah tab, split screen, atau menggunakan ekstensi browser akan langsung menghentikan ujian dan menangguhkan akun Anda.
            </p>
            {fsBlockReason && (
              <p className="rounded-xl border border-th-rose-dark bg-th-rose/20 px-4 py-2 text-xs text-th-rose-darker">
                {fsBlockReason}
              </p>
            )}
          </div>
          <ButtonUni
            type="button"
            onClick={requestStrictFullscreen}
            className="rounded-xl bg-th-blue px-6 py-3 text-sm font-bold text-th-blue-darker"
          >
            Masuk Layar Penuh & Mulai Ujian
          </ButtonUni>
        </div>
      )}

      {/* LAYAR PERSIAPAN UJIAN — menutupi proses koneksi/download dari santri */}
      {phase !== 'ready' && (
        <>
          {/* BG — solid saat masuk (handoff dari overlay Theme), fade out saat reveal */}
          <motion.div
            className="fixed inset-0 z-40 bg-primary"
            initial={{ opacity: 1 }}
            animate={{ opacity: phase === 'reveal' ? 0 : 1 }}
            transition={
              phase === 'reveal'
                ? { delay: 0.35, duration: 0.8, ease: 'easeInOut' }
                : { duration: 0 }
            }
          />

          {/* Konten: mapel besar + label + status */}
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden pointer-events-none select-none">
            <motion.div
              animate={{
                opacity: phase === 'prepare' ? 1 : 0,
                scale: phase === 'prepare' ? 1 : 0.9,
              }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
              className="flex flex-col items-center gap-2"
            >
              <h1 className="text-[clamp(48px,9vw,130px)] font-black leading-none text-th-blue tracking-tight text-center">
                {exam.mapel}
              </h1>
              <p className="text-sm font-medium tracking-wide text-th-grey">
                {labelUjian(exam)}
              </p>
              <motion.p
                animate={{ opacity: [0.35, 1, 0.35] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                className="mt-8 text-sm text-th-grey"
              >
                {isAdminPreview ? 'Mode Preview Ujian...' : 'Menyiapkan Ujian...'}
              </motion.p>
            </motion.div>
          </div>
        </>
      )}

      {isTestMode && (
        <button
          type="button"
          onClick={() => {
            setIsOffline(true)
            handleConnectionLost()
          }}
          className="fixed bottom-4 right-4 z-50 rounded-xl border border-th-grey bg-primary px-4 py-2 text-xs font-bold text-ink shadow-lg cursor-pointer"
        >
          📡 Simulasi: Putuskan Koneksi
        </button>
      )}
    </div>
  )
}

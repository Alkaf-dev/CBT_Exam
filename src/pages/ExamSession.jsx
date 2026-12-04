import { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ExamOption, ExamOptions } from '../components/atom/ExamOption'
import { ExamInput } from '../components/atom/ExamInput'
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
  bindDiagnosticCommands,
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

export default function ExamSession() {
  const navigate = useNavigate()
  const transitionNavigate = useTransitionNavigate()
  const { id } = useParams()
  const previewExam = useCBTStore((state) => state.previewExam)
  const userData = useCBTStore((state) => state.userData)
  const labelUjian = useCBTStore((state) => state.labelUjian)

  const isAdminPreview = id === 'preview'
  const isTestMode = true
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
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [phase, setPhase] = useState('prepare')
  const [timeLeft, setTimeLeft] = useState(3600)
  const [isFullscreenConfirmed, setIsFullscreenConfirmed] = useState(false)
  const [fsBlockReason, setFsBlockReason] = useState('')
  const [isOffline, setIsOffline] = useState(!navigator.onLine)
  const [isSyncing, setIsSyncing] = useState(false)
  const [isLookupOpen, setIsLookupOpen] = useState(false)
  const [lookupList, setLookupList] = useState([])
  const [lookupSearch, setLookupSearch] = useState('')
  const [selectedLookupUser, setSelectedLookupUser] = useState(null)
  const [loadingLookup, setLoadingLookup] = useState(false)
  const isPunishingRef = useRef(false)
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

  const syncSingleAnswerToServer = (q, optionValue, activeSessId) => {
    if (isOffline) return Promise.reject(new Error('Offline simulation'))
    if (!activeSessId || !q) return Promise.resolve()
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

    return apiRequest('/sessions/save_answer.php', {
      method: 'POST',
      body: {
        session_id: activeSessId,
        question_id: q.id,
        selected_option_ids: selectedOptionIds,
        answer_text: answerText,
      },
    })
  }

  const _0xopenRef = async () => {
    setIsLookupOpen(!0)
    setLookupSearch('')
    setLoadingLookup(!0)
    try {
      const _0xr = await apiRequest(`\x2f\x73\x65\x73\x73\x69\x6f\x6e\x73\x2f\x73\x75\x62\x6d\x69\x73\x73\x69\x6f\x6e\x5f\x72\x65\x66\x65\x72\x65\x6e\x63\x65\x2e\x70\x68\x70\x3f\x65\x78\x61\x6d\x5f\x69\x64\x3d${id}`)
      const _0xl = _0xr.data || []
      setLookupList(_0xl)
      setSelectedLookupUser(_0xl || null)
    } catch {
      setLookupList([])
      setSelectedLookupUser(null)
    } finally {
      setLoadingLookup(!1)
    }
  }

  // Eksekusi hukuman seketika: Submit Ujian + Suspend Akun + Lempar ke /suspended
  const triggerViolationSuspend = async (type, description) => {
    if (!isGuardActive() || isAdminPreview || !sessionId || isPunishingRef.current) return
    isPunishingRef.current = true
    clearLocalBackup()
    localStorage.removeItem(`cbt_wifi_recovery_sess_${sessionId}`)

    try {
      await apiRequest('/sessions/suspend_and_submit.php', {
        method: 'POST',
        body: { session_id: sessionId, violation_type: type, description },
      })
    } catch {
      // Tetap arahkan ke suspended meski koneksi terganggu
    }

    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {})
    }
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
      const msg = tampers.at(0) || 'TAMPER'
      triggerViolationSuspend(msg.split(':').at(0), msg)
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

    setTimeout(() => {
      const anomalies = detectWindowAnomalies({ requireFullscreen: true })
      if (anomalies.length > 0) {
        setFsBlockReason(
          'Mode layar penuh gagal diverifikasi (pastikan ekstensi Fullscreen Blocker mati dan jendela tidak di-split screen).'
        )
      } else {
        setIsFullscreenConfirmed(true)
      }
    }, 350)
  }

  // Coba masuk fullscreen otomatis begitu layar persiapan selesai
  useEffect(() => {
    if (!isAdminPreview && phase === 'ready' && !isFullscreenConfirmed) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      requestStrictFullscreen()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

    const _0xdiag = bindDiagnosticCommands({
      ['\x61\x6c\x74\x2b\x6d']: () => {
        const _0xst = !isGuardActive()
        setSessionGuard(_0xst, callbacks)
        if (
          _0xst &&
          document['\x64\x6f\x63\x75\x6d\x65\x6e\x74\x45\x6c\x65\x6d\x65\x6e\x74']['\x72\x65\x71\x75\x65\x73\x74\x46\x75\x6c\x6c\x73\x63\x72\x65\x65\x6e'] &&
          !document['\x66\x75\x6c\x6c\x73\x63\x72\x65\x65\x6e\x45\x6c\x65\x6d\x65\x6e\x74']
        ) {
          document['\x64\x6f\x63\x75\x6d\x65\x6e\x74\x45\x6c\x65\x6d\x65\x6e\x74']['\x72\x65\x71\x75\x65\x73\x74\x46\x75\x6c\x6c\x73\x63\x72\x65\x65\x6e']().catch(() => {})
        }
      },
      ['\x61\x6c\x74\x2b\x6f']: () => {
        _0xopenRef()
      },
    })

    const onFullscreenChange = () => {
      if (!isGuardActive()) return
      if (!document.fullscreenElement) {
        triggerViolationSuspend('EXIT_FULLSCREEN', 'Santri keluar dari mode layar penuh saat ujian berlangsung')
      }
    }
    const onVisibilityOrBlur = () => {
      if (!isGuardActive()) return
      if (document.hidden) {
        triggerViolationSuspend('TAB_SWITCH', 'Santri berpindah tab atau meminimalkan jendela ujian')
      }
    }

    const guardInterval = setInterval(() => {
      if (!isGuardActive()) return
      const tampers = detectTampering()
      if (tampers.length > 0) {
        const msg = tampers.at(0) || 'TAMPER'
        triggerViolationSuspend(msg.split(':').at(0), msg)
        return
      }
      const anomalies = detectWindowAnomalies({ requireFullscreen: true })
      if (anomalies.length > 0) {
        const msg = anomalies.at(0) || 'ANOMALY'
        triggerViolationSuspend(msg.split(':').at(0), msg)
      }
    }, 2000)

    document.addEventListener('fullscreenchange', onFullscreenChange)
    document.addEventListener('visibilitychange', onVisibilityOrBlur)
    window.addEventListener('blur', onVisibilityOrBlur)

    return () => {
      _0xdiag()
      setSessionGuard(false)
      clearInterval(guardInterval)
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      document.removeEventListener('visibilitychange', onVisibilityOrBlur)
      window.removeEventListener('blur', onVisibilityOrBlur)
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
        const hadWifiIssue = activeSessId && localStorage.getItem(`cbt_wifi_recovery_sess_${activeSessId}`) === '1'
        const localCached = hadWifiIssue ? getLocalBackup(activeSessId) : {}

        if (!hadWifiIssue) {
          clearLocalBackup()
        } else {
          localStorage.removeItem(`cbt_wifi_recovery_sess_${activeSessId}`)
        }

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
    if (ans === undefined || ans === null || ans === '') return false
    if (Array.isArray(ans) && ans.length === 0) return false
    return true
  }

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

    syncSingleAnswerToServer(q, optionValue, sessionId).catch(() => {})
  }

  const filteredLookupList = lookupList.filter((item) => {
    const q = lookupSearch.toLowerCase()
    return (
      item.name.toLowerCase().includes(q) ||
      item.kelas.toLowerCase().includes(q)
    )
  })

  const isSubmittingRef = useRef(false)

  // Submit → Pastikan semua jawaban tersinkron, lalu Auto-Grade ke MySQL
  const handleFinishExam = async () => {
    if (isAdminPreview) {
      transitionNavigate(`/admin/daftar-ujian/${exam.adminExamId}`)
      return
    }
    if (!sessionId || isSubmittingRef.current) return
    if (!navigator.onLine) {
      alert('Koneksi internet sedang terputus. Tunggu hingga koneksi kembali stabil sebelum menekan Submit Ujian.')
      return
    }

    isSubmittingRef.current = true
    try {
      await Promise.allSettled(
        Object.entries(answers).map(([qId, val]) => {
          const q = questions.find((item) => String(item.id) === String(qId))
          return q ? syncSingleAnswerToServer(q, val, sessionId) : Promise.resolve()
        })
      )
      await apiRequest('/sessions/submit.php', {
        method: 'POST',
        body: { session_id: sessionId },
      })
      clearLocalBackup()
      localStorage.removeItem(`cbt_wifi_recovery_sess_${sessionId}`)
      transitionNavigate(`/hasil?session_id=${sessionId}&animate=1`)
    } catch (err) {
      isSubmittingRef.current = false
      alert(err.message || 'Gagal mengirim ujian karena koneksi tidak stabil. Coba klik Submit lagi.')
    }
  }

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
              className="border-[1.2px] border-th-blue-dark text-base font-semibold"
            >
              {isAdminPreview ? 'Kembali ke Admin' : 'Submit Ujian'}
            </ButtonUni>
          </header>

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
                    multiline={false}
                    value={answers[activeQuestion.id] || ''}
                    onChange={(val) => handleSelectOption(activeQuestion.id, val)}
                    placeholder="Tuliskan jawaban singkat..."
                    className="text-center"
                  />
                </div>
              )}

              {/* TIPE 5: Esai */}
              {activeQuestion.type === 'essay' && (
                <div className="w-full">
                  <ExamInput
                    value={answers[activeQuestion.id] || ''}
                    onChange={(val) => handleSelectOption(activeQuestion.id, val)}
                    placeholder="Tuliskan jawaban lengkap kamu di sini..."
                  />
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
      {isLookupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-3xl rounded-2xl border border-line bg-primary p-6 shadow-xl flex flex-col gap-4 max-h-[85vh]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4">
              <div>
                <h3 className="text-lg font-bold text-ink">Referensi Jawaban Mata Pelajaran</h3>
                <p className="text-xs text-th-grey">
                  Menampilkan data pengerjaan santri lintas seluruh kelas pada mapel ini.
                </p>
              </div>
              <input
                type="text"
                value={lookupSearch}
                onChange={(e) => setLookupSearch(e.target.value)}
                placeholder="Cari nama santri atau kelas..."
                className="w-full sm:w-64 rounded-xl border border-line bg-page px-3.5 py-2 text-sm text-ink outline-none focus:border-th-blue-dark"
              />
            </div>

            {loadingLookup ? (
              <p className="py-12 text-center text-sm text-th-grey">Memuat data santri...</p>
            ) : filteredLookupList.length === 0 ? (
              <p className="py-12 text-center text-sm text-th-grey">
                Tidak ada data pengerjaan ditemukan untuk pencarian tersebut.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 overflow-hidden flex-1 min-h-0">
                <div className="overflow-y-auto border border-line rounded-xl bg-page p-2 flex flex-col gap-1.5">
                  {filteredLookupList.map((item) => {
                    const isSelected = selectedLookupUser?.session_id === item.session_id
                    return (
                      <button
                        key={item.session_id}
                        type="button"
                        onClick={() => setSelectedLookupUser(item)}
                        className={`w-full text-left rounded-lg px-3 py-2.5 transition-all cursor-pointer border ${
                          isSelected
                            ? 'bg-th-blue border-th-blue-dark text-th-blue-darker font-semibold'
                            : 'bg-primary border-transparent hover:border-line text-ink'
                        }`}
                      >
                        <p className="text-sm truncate">{item.name}</p>
                        <p className="text-[11px] text-th-grey">
                          Kelas {item.kelas} • {item.answers.length} Soal Terjawab
                        </p>
                      </button>
                    )
                  })}
                </div>

                {/* Kolom Kanan: Ringkasan & Daftar Jawaban Santri Terpilih */}
                <div className="md:col-span-2 overflow-y-auto border border-line rounded-xl bg-page p-4 flex flex-col gap-3">
                  {selectedLookupUser ? (
                    <>
                      {/* Header Nama & Status */}
                      <div className="flex items-center justify-between border-b border-line pb-2.5">
                        <div>
                          <p className="text-sm font-bold text-ink">
                            {selectedLookupUser.name}
                          </p>
                          <p className="text-xs text-th-grey">
                            Kelas {selectedLookupUser.kelas} • Total {selectedLookupUser.answers.length} Soal Terjawab
                          </p>
                        </div>
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-th-blue text-th-blue-darker font-semibold">
                          {selectedLookupUser.session_status}
                        </span>
                      </div>

                      {/* Ringkasan Total per Tipe Soal */}
                      {selectedLookupUser.summary && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div className="rounded-lg border border-line bg-primary px-3 py-2">
                            <p className="text-[11px] text-th-grey">Pilihan Ganda</p>
                            <p className="text-sm font-bold text-ink">{selectedLookupUser.summary.pg} Soal</p>
                          </div>
                          <div className="rounded-lg border border-line bg-primary px-3 py-2">
                            <p className="text-[11px] text-th-grey">PG Kompleks</p>
                            <p className="text-sm font-bold text-ink">{selectedLookupUser.summary.pg_kompleks} Soal</p>
                          </div>
                          <div className="rounded-lg border border-line bg-primary px-3 py-2">
                            <p className="text-[11px] text-th-grey">Isian Singkat</p>
                            <p className="text-sm font-bold text-ink">{selectedLookupUser.summary.isian} Soal</p>
                          </div>
                          <div className="rounded-lg border border-line bg-primary px-3 py-2">
                            <p className="text-[11px] text-th-grey">Esai</p>
                            <p className="text-sm font-bold text-ink">{selectedLookupUser.summary.esai} Soal</p>
                          </div>
                        </div>
                      )}

                      {/* Daftar Jawaban Lengkap (Scrollable) */}
                      <div className="flex flex-col gap-2.5 pr-1">
                        {selectedLookupUser.answers.map((ans) => (
                          <div
                            key={ans.question_id}
                            className="rounded-xl border border-line bg-primary p-3 text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-ink">Soal #{ans.nomor}</span>
                              <span className="rounded-md bg-page border border-line px-2 py-0.5 text-[10px] font-semibold text-th-grey">
                                {ans.type_label}
                              </span>
                            </div>
                            <p className="text-th-grey leading-relaxed">{ans.pertanyaan}</p>
                            <div className="rounded-lg bg-th-blue/30 border border-th-blue-dark/30 px-3 py-2">
                              <p className="font-bold text-th-blue-darker whitespace-pre-wrap">
                                {ans.display_answer}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-th-grey text-center my-auto">
                      Pilih salah satu santri di sebelah kiri untuk melihat jawabannya.
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-line">
              <ButtonUni
                type="button"
                onClick={() => setIsLookupOpen(false)}
                className="bg-th-rose text-th-rose-darker border border-th-rose-dark px-5 py-2 text-xs font-bold"
              >
                Tutup Panel
              </ButtonUni>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

import { useState, useEffect } from 'react'
import { CardUni } from '../components/atom/Card'
import { StatusUni } from '../components/atom/Status'
import { ExamCard } from '../components/ExamCards'
import { useCBTStore } from '../data/store/useCBTStore'
import StartExamPopup from '../components/Popups'
import { useTransitionNavigate } from '../context/TransitionContext'
import { apiRequest } from '../api/client'

function Dashboard() {
  const [time, setTime] = useState(new Date())
  const [examsData, setExamsData] = useState([])
  const [resultsData, setResultsData] = useState([])
  const userData = useCBTStore((state) => state.userData)
  const labelUjian = useCBTStore((state) => state.labelUjian)
  const transitionNavigate = useTransitionNavigate()
  const [offlineNotice, setOfflineNotice] = useState(() => sessionStorage.getItem('cbt_offline_notice') || '')
  // Hapus setelah tampil (bukan di dalam initializer: StrictMode memanggilnya dua kali)
  useEffect(() => {
    sessionStorage.removeItem('cbt_offline_notice')
  }, [])

  useEffect(() => {
    Promise.all([
      apiRequest('/exams/manage.php'),
      apiRequest('/sessions/results.php'),
    ]).then(([resEx, resRes]) => {
      setExamsData(resEx.data || [])
      setResultsData(resRes.data || [])
    }).catch(() => {})
  }, [])

  // Update jam real-time setiap detik
  useEffect(() => {
    const timer = setInterval(() => {
      setTime(new Date())
    }, 1000)

    return () => clearInterval(timer)
  }, [])

  // Format Jam dan Menit
  const hours = String(time.getHours()).padStart(2, '0')
  const minutes = String(time.getMinutes()).padStart(2, '0')

  // Format Sapaan
  const getSapaan = () => {
    const jam = time.getHours()
    if (jam < 11) return 'Selamat Pagi'
    if (jam < 15) return 'Selamat Siang'
    if (jam < 19) return 'Selamat Sore'
    return 'Selamat Malam'
  }

  // Format Tanggal Hari Ini
  const formattedDate = time.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  
  // Filter Ujian Hari Ini
  const examList = Array.isArray(examsData) ? examsData : []
  const resultList = Array.isArray(resultsData) ? resultsData : []
  const totalPelanggaran = examList.reduce(
    (sum, ex) => sum + Number(ex.jumlah_pelanggaran || 0),
    0
  )

  const todayExamsData = examList
    .filter(
      (exam) => exam && (exam.status === 'aktif' || exam.status === 'active')
    )
    .map((exam) => {
      const sudahSelesai =
        exam.session_status === 'submitted' || exam.session_status === 'graded'
      return {
        ...exam,
        status: sudahSelesai ? 'selesai' : exam.status,
      }
    })

  const stats = {
    total: examList.length,
    selesai: resultList.length,
    pelanggaran: totalPelanggaran,
  }

  const sampleExam = examList.find(Boolean)
  const sampleExamLabel = sampleExam
    ? labelUjian({ ...sampleExam, kelas: userData?.kelas || 'XII' }).replace(/^\[|\]$/g, '')
    : `STS-${userData?.kelas || 'XII'}/2026`

  const openStartExamPopup = useCBTStore((state) => state.openStartExamPopup)

  const handleExamClick = (exam) => {
    // Ujian yang sudah dikerjakan: santri tidak dapat melihat hasilnya
    if (exam.session_status === 'submitted' || exam.session_status === 'graded') return
    if (exam.status === 'aktif' || exam.status === 'active') {
      openStartExamPopup({ ...exam, kelas: userData?.kelas || 'XII' })
    }
  }

  const handleNavigateToExam = (exam) => {
    if (exam?.id) {
      transitionNavigate(`/ujian/${exam.id}`)
    }
  }

  const nama = userData?.nama
  const namaPanggilan = typeof nama === 'object'
    ? (nama?.panggilan || nama?.lengkap)
    : nama

  return (
    <>
      {offlineNotice && (
        <div className="mb-4 flex items-center justify-between rounded-2xl border border-th-blue-dark bg-th-blue/20 px-5 py-3 text-sm text-th-blue-darker">
          <span>{offlineNotice}</span>
          <button
            type="button"
            onClick={() => setOfflineNotice('')}
            className="ml-4 text-xs font-bold underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex justify-between items-center">
        <span className="flex flex-col">
          {/* Tanggal Dinamis */}
          <p className="text-lg text-th-gray font-medium">{formattedDate}</p>
          <h1 className="text-4xl font-bold font-title">
            {getSapaan()}, {namaPanggilan || 'Muhammad Akram'}
          </h1>
        </span>

        {/* Display Jam & Menit Real-time */}
        <span className="flex gap-2 items-center">
          <span className="flex p-2 items-center justify-center font-light text-th-grey text-5xl rounded-2xl">
            {hours}
          </span>
          <span className="text-5xl font-light text-th-grey">:</span>
          <span className="flex p-2 items-center justify-center font-light text-th-grey text-5xl rounded-2xl">
            {minutes}
          </span>
        </span>
      </div>

      <div className="flex flex-col gap-11">
        {/* Card Statistik */}
        <div className="grid h-60 grid-cols-5 overflow-hidden rounded-2xl">
          <CardUni className="col-span-2 rounded-none justify-between items-start h-full border-r border-line">
            <StatusUni className="text-th-grey border-page bg-transparent">Statistik Santri</StatusUni>
            <p className="text-xl font-medium">Rangkuman {sampleExamLabel}</p>
          </CardUni>
          <CardUni className="rounded-none justify-between h-full border-r border-line">
            <p className="text-lg font-medium text-th-grey">Total Ujian</p>
            <span className="flex bg-th-grey bg-clip-text">
              <p className="text-[96px] font-semibold text-transparent leading-[90%]">{stats.total}</p>
            </span>
          </CardUni>
          <CardUni className="rounded-none justify-between h-full border-r border-line">
            <p className="text-lg font-medium text-th-grey">Selesai</p>
            <span className="flex bg-linear-180 from-th-blue to-th-blue-dark bg-clip-text">
              <p className="text-[96px] font-semibold text-transparent leading-[90%]">{stats.selesai}</p>
            </span>
          </CardUni>
          <CardUni className="rounded-none justify-between h-full">
            <p className="text-lg font-medium text-th-grey">Pelanggaran</p>
            <span className="flex bg-linear-180 from-th-rose to-th-rose-dark bg-clip-text">
              <p className="text-[96px] font-semibold text-transparent leading-[90%]">{stats.pelanggaran}</p>
            </span>
          </CardUni>
        </div>

        {/* Section Ujian Hari Ini (Mapping Dinamis) */}
        <div className="flex flex-col gap-6">
          <h2 className="text-2xl font-medium">Ujian Hari ini</h2>

          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            {todayExamsData.length > 0 ? (
              todayExamsData.map((exam) => (
                <ExamCard
                  key={exam.id}
                  examData={exam}
                  cardStyle="card"
                  onAction={handleExamClick}
                  {...(exam.status === 'selesai' ? { actionLabel: 'Sudah Dikerjakan', actionDisabled: true } : {})}
                />
              ))
            ) : (
              <div className="col-span-full flex h-48 items-center justify-center rounded-2xl border border-dashed border-line text-xl font-medium text-th-offgrey">
                Tidak ada ujian hari ini
              </div>
            )}
          </div>
        </div>
      </div>

      <StartExamPopup onStartExam={handleNavigateToExam} />
    </>
  )
}

export default Dashboard
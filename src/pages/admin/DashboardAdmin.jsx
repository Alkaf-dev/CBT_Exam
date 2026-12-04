import { useEffect, useState } from 'react'
import { CardUni } from '../../components/atom/Card'
import { StatusUni } from '../../components/atom/Status'
import { ExamCard } from '../../components/ExamCards'
import { useCBTStore } from '../../data/store/useCBTStore'
import { useTransitionNavigate } from '../../context/TransitionContext'
import { apiRequest } from '../../api/client'

function DashboardAdmin() {
  const [time, setTime] = useState(new Date())
  const [exams, setExams] = useState([])
  const [results, setResults] = useState([])
  const userData = useCBTStore((state) => state.userData)
  const transitionNavigate = useTransitionNavigate()

  useEffect(() => {
    Promise.all([
      apiRequest('/exams/manage.php'),
      apiRequest('/sessions/results.php'),
    ]).then(([resEx, resRes]) => {
      setExams(resEx.data || [])
      setResults(resRes.data || [])
    }).catch(() => {})
  }, [])

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const hours = String(time.getHours()).padStart(2, '0')
  const minutes = String(time.getMinutes()).padStart(2, '0')
  const greeting = time.getHours() < 11
    ? 'Selamat Pagi'
    : time.getHours() < 15
      ? 'Selamat Siang'
      : time.getHours() < 19
        ? 'Selamat Sore'
        : 'Selamat Malam'
  const formattedDate = time.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const adminName = userData?.nama?.lengkap || 'Administrator'
  const todayStr = new Date().toISOString().slice(0, 10)

  const adminStats = {
    totalExams: exams.length,
    needsCorrection: results.filter((r) => r.session_status === 'submitted').length,
    violations: exams.reduce((total, ex) => total + Number(ex.jumlah_pelanggaran || 0), 0),
  }

  const todayExams = exams
    .filter((ex) => ex.tanggal === todayStr || ex.status === 'aktif')
    .map((ex) => ({
      ...ex,
      actionLabel:
        ex.status === 'aktif'
          ? 'Lihat Progress'
          : ex.status === 'selesai'
            ? 'Koreksi Jawaban'
            : 'Kelola Soal',
    }))

  const handleOpenExam = (exam) => {
    const tab = exam.status === 'draft' ? 'pertanyaan' : 'jawaban'
    transitionNavigate(`/admin/daftar-ujian/${exam.id}?tab=${tab}`)
  }

  return (
    <>
      <div className="flex justify-between items-center">
        <span className="flex flex-col">
          <p className="text-lg text-th-gray font-medium">{formattedDate}</p>
          <h1 className="text-4xl font-bold font-title">
            {greeting}, {adminName}
          </h1>
        </span>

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
        <div className="grid h-60 grid-cols-5 overflow-hidden rounded-2xl">
          <CardUni className="col-span-2 rounded-none justify-between items-start h-full border-r border-line">
            <StatusUni className="text-th-grey border-page bg-transparent">Statistik Ujian</StatusUni>
            <p className="text-xl font-medium">
              Tinjauan<br />STS-XII/2026
            </p>
          </CardUni>
          <CardUni className="rounded-none justify-between h-full border-r border-line">
            <p className="text-lg font-medium text-th-grey">Total Ujian</p>
            <span className="flex bg-th-grey bg-clip-text">
              <p className="text-[96px] font-semibold text-transparent leading-[90%]">{adminStats.totalExams}</p>
            </span>
          </CardUni>
          <CardUni className="rounded-none justify-between h-full border-r border-line">
            <p className="text-lg font-medium text-th-grey">Perlu Koreksi</p>
            <span className="flex bg-linear-180 from-th-blue to-th-blue-dark bg-clip-text">
              <p className="text-[96px] font-semibold text-transparent leading-[90%]">{adminStats.needsCorrection}</p>
            </span>
          </CardUni>
          <CardUni className="rounded-none justify-between h-full">
            <p className="text-lg font-medium text-th-grey">Pelanggaran</p>
            <span className="flex bg-linear-180 from-th-rose to-th-rose-dark bg-clip-text">
              <p className="text-[96px] font-semibold text-transparent leading-[90%]">{adminStats.violations}</p>
            </span>
          </CardUni>
        </div>

        <div className="flex flex-col gap-6">
          <h2 className="text-2xl font-medium">Ujian Hari ini</h2>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            {todayExams.length > 0 ? (
              todayExams.map((exam) => (
                <ExamCard
                  key={exam.id}
                  examData={exam}
                  cardStyle="card"
                  actionLabel={exam.actionLabel}
                  onAction={handleOpenExam}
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
    </>
  )
}

export default DashboardAdmin

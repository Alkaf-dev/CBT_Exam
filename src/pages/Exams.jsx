import { useEffect, useState } from 'react'
import { SearchBar } from '../components/atom/SearchBar'
import { ExamCard } from '../components/ExamCards'
import StartExamPopup from '../components/Popups'
import { useCBTStore } from '../data/store/useCBTStore'
import { SegmentedControl, SegmentedOption } from '../components/atom/SegmentControl'
import { FilterCheckbox } from '../components/atom/Checkbox'
import { ButtonUni } from '../components/atom/Button'
import { useTransitionNavigate } from '../context/TransitionContext'
import { apiRequest } from '../api/client'

function Exams() {
  const [searchQuery, setSearchQuery] = useState('')
  const [tipeFilter, setTipeFilter] = useState('Semua')
  const [showSelesai, setShowSelesai] = useState(false)
  const [showRemedial, setShowRemedial] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [examsData, setExamsData] = useState([])
  const [resultsData, setResultsData] = useState([])
  const userData = useCBTStore((state) => state.userData)
  const transitionNavigate = useTransitionNavigate()
  const openStartExamPopup = useCBTStore((state) => state.openStartExamPopup)

  useEffect(() => {
    Promise.all([
      apiRequest('/exams/manage.php'),
      apiRequest('/sessions/results.php'),
    ]).then(([resEx, resRes]) => {
      setExamsData(resEx.data || [])
      setResultsData(resRes.data || [])
    }).catch(() => {})
  }, [])

  const enrichedExams = examsData.map((exam) => {
    const hasil = resultsData.find((r) => Number(r.exam_id) === Number(exam.id)) || null
    const sudahDikerjakan = Boolean(hasil || exam.session_status === 'submitted' || exam.session_status === 'graded')
    return {
      ...exam,
      kelas: userData?.kelas || 'XII',
      status: sudahDikerjakan ? 'selesai' : exam.status,
      hasil,
      isRemedial: hasil?.status === 'remedial',
    }
  })

  // Pipeline filter: search + tipe + status
  const filteredExams = enrichedExams.filter((exam) => {
    const q = searchQuery.toLowerCase()
    const matchSearch =
      exam.mapel.toLowerCase().includes(q) || exam.judul.toLowerCase().includes(q)

    const matchTipe = tipeFilter === 'Semua' || exam.tipe === tipeFilter

    // Checkbox: kalau tidak ada yang dicentang → tampilkan semua status
    const noStatusFilter = !showSelesai && !showRemedial
    const matchStatus =
      noStatusFilter ||
      (showSelesai && exam.status === 'selesai') || // ujian remedial otomatis termasuk (statusnya memang selesai)
      (showRemedial && exam.isRemedial)

    return matchSearch && matchTipe && matchStatus
  })

  // Memisahkan kategori ujian
  const activeExams = filteredExams.filter((exam) => exam.status === 'aktif')
  const otherExams = filteredExams
    .filter((exam) => exam.status !== 'aktif')
    .sort((a, b) => Number(a.isRemedial) - Number(b.isRemedial))

  // Trigger aksi ketika tombol di kartu ujian diklik
  const handleExamAction = (exam) => {
    if (exam.status === 'aktif') {
      openStartExamPopup(exam)
    } else if (exam.hasil?.session_id || exam.session_id) {
      transitionNavigate(`/hasil?session_id=${exam.hasil?.session_id || exam.session_id}`)
    }
  }

  // Callback saat tombol "Mulai Ujian" di dalam Popup diklik
  const handleConfirmStartExam = (exam) => {
    transitionNavigate(`/ujian/${exam.id}`)
  }

  const visibleActiveExams = showAll ? activeExams : activeExams.slice(0, 4)
  const visibleOtherExams = showAll ? otherExams : otherExams.slice(0, 4)
  const hasMoreExams = activeExams.length > 4 || otherExams.length > 4

  return (
    <>
      <div className="flex justify-between items-center">
        <h1 className="text-4xl font-bold font-title">Semua Ujian</h1>
        <div className="flex items-center gap-2">
          <SearchBar
            className="h-10"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />

          <SegmentedControl value={tipeFilter} onChange={setTipeFilter}>
            <SegmentedOption value="Semua">Semua</SegmentedOption>
            <SegmentedOption value="SAS">SAS</SegmentedOption>
            <SegmentedOption value="STS">STS</SegmentedOption>
          </SegmentedControl>

          <div className="flex gap-4 pl-1">
            <FilterCheckbox label="Selesai" checked={showSelesai} onChange={setShowSelesai} />
            <FilterCheckbox label="Remedial" checked={showRemedial} onChange={setShowRemedial} />
          </div>
        </div>
      </div>

      {/* Ujian Berlangsung */}
      <div className="flex flex-col gap-4">
        <h2 className="text-2xl font-medium">Ujian Berlangsung</h2>
        <ul className="flex flex-col gap-2">
          {activeExams.length > 0 ? (
            visibleActiveExams.map((exam) => (
              <li key={exam.id}>
                <ExamCard
                  examData={exam}
                  cardStyle="list"
                  onAction={handleExamAction}
                />
              </li>
            ))
          ) : (
            <p className="text-th-offgrey py-2">Tidak ada ujian yang sedang berlangsung.</p>
          )}
        </ul>
      </div>

      {/* Daftar Ujian Lainnya / Semua Ujian */}
      <div className="flex flex-col gap-4">
        <h2 className="text-2xl font-medium">Daftar Ujian Lainnya</h2>
        <ul className="flex flex-col gap-2">
          {otherExams.length > 0 ? (
            visibleOtherExams.map((exam) => (
              <li key={exam.id}>
                <ExamCard
                  examData={exam}
                  cardStyle="list"
                  onAction={handleExamAction}
                />
              </li>
            ))
          ) : (
            <p className="text-th-grey italic py-2">Tidak ada ujian lainnya.</p>
          )}
        </ul>
      </div>

      {hasMoreExams && (
        <ButtonUni
          onClick={() => setShowAll((current) => !current)}
          className="mx-auto -mt-2 border border-line bg-transparent py-4 px-8 text-th-grey font-bold"
        >
          {showAll ? 'Tampilkan Lebih Sedikit' : 'Lihat Semua'}
        </ButtonUni>
      )}

      {/* Modal Popup Konfirmasi Mulai Ujian */}
      <StartExamPopup onStartExam={handleConfirmStartExam} />
    </>
  )
}

export default Exams
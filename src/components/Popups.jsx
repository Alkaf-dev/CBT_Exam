import { useCBTStore } from '../data/store/useCBTStore'
import { CardUni } from './atom/Card'
import { ButtonUni } from './atom/Button'

export default function StartExamPopup({ onStartExam }) {
  const activeExam = useCBTStore((state) => state.activeExam)
  const isPopupOpen = useCBTStore((state) => state.isPopupOpen)
  const closeStartExamPopup = useCBTStore((state) => state.closeStartExamPopup)
  const labelUjian = useCBTStore((state) => state.labelUjian)

  if (!isPopupOpen || !activeExam) return null

  const soal = Array.isArray(activeExam.soal) ? activeExam.soal : []
  const pilihanGanda = soal.length > 0
    ? soal.filter((item) => item.tipe === 'pg' || item.tipe === 'pg-kompleks').length
    : Number(activeExam.jumlah_pg || 0)
  const essay = soal.length > 0
    ? soal.filter((item) => item.tipe === 'esai' || item.tipe === 'isian').length
    : Number(activeExam.jumlah_esai || 0)
  const totalSoal = soal.length > 0
    ? soal.length
    : Number(activeExam.total_soal ?? activeExam.totalSoal ?? (pilihanGanda + essay))

  const hitungDurasiMenit = () => {
    if (activeExam.jam_mulai && activeExam.jam_selesai) {
      const [h1, m1] = String(activeExam.jam_mulai).split(':').map(Number)
      const [h2, m2] = String(activeExam.jam_selesai).split(':').map(Number)
      const diff = (h2 * 60 + m2) - (h1 * 60 + m1)
      if (diff > 0) return diff
    }
    return Number(activeExam.durasi) || 90
  }

  const durasiMenit = hitungDurasiMenit()
  const jamTeks = activeExam.jam
    ? activeExam.jam
    : activeExam.jam_mulai && activeExam.jam_selesai
      ? `${String(activeExam.jam_mulai).slice(0, 5)} - ${String(activeExam.jam_selesai).slice(0, 5)}`
      : '07:30 - 09:00'

  const handleStart = () => {
    if (onStartExam) onStartExam(activeExam)
    closeStartExamPopup()
  }

  const handleBackdropClick = (event) => {
    if (event.target === event.currentTarget) closeStartExamPopup()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm animate-fade-in"
      onClick={handleBackdropClick}
    >
      <CardUni className="h-max w-full max-w-md rounded-2xl bg-primary shadow-2xl p-0">
        <div className="flex justify-between items-start rounded-t-2xl bg-th-rose px-6 py-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-xl font-medium text-white">
              {activeExam.mapel || activeExam.judul}
            </h1>
            <p className="text-sm uppercase tracking-wide text-th-rose-dark">
              {labelUjian(activeExam)}
            </p>
          </div>

          <div className="flex flex-col items-end gap-1">
            <p className="text-xl font-medium text-white">
              {jamTeks}
            </p>
            <p className="text-sm text-th-rose-dark">
              {durasiMenit} Menit
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 p-6 text-ink">
          <p className="text-sm font-medium">Perhatikan hal berikut saat ujian berlangsung :</p>
          <ul className="list-disc list-inside space-y-1 pl-2 text-xs leading-relaxed text-ink mb-11">
            <li>Doa dan baca bismillah</li>
            <li>Jujur dan tidak menyontek</li>
            <li>Baca soal perlahan dengan teliti</li>
            <li>Jawaban akan dikumpulkan bila waktu telah habis</li>
          </ul>
          <p className="text-sm font-medium">Total soal : <span className="font-normal">{totalSoal} ({pilihanGanda} Pilihan Ganda, {essay} Essay)</span></p>
        </div>

        <div className="grid grid-cols-3 gap-3 py-4 px-6 border-t border-th-offgrey">
          <ButtonUni
            onClick={closeStartExamPopup}
            className="border border-line bg-transparent py-2 h-11 text-xs text-th-grey transition-colors hover:bg-page"
          >
            Batal
          </ButtonUni>
          <ButtonUni
            onClick={handleStart}
            className="col-span-2 bg-th-rose py-2 h-11 text-xs font-bold text-th-rose-darker transition-opacity hover:opacity-90"
          >
            Mulai Ujian
          </ButtonUni>
        </div>
      </CardUni>
    </div>
  )
}

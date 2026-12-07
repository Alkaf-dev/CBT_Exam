import { useSearchParams } from 'react-router'
import { useState, useEffect } from 'react'
import { CardUni } from '../components/atom/Card'
import { StatusUni } from '../components/atom/Status'
import { ButtonUni } from '../components/atom/Button'
import { ExamOption } from '../components/atom/ExamOption'
import { ExamInput } from '../components/atom/ExamInput'
import { motion, AnimatePresence } from 'framer-motion'
import { twMerge } from 'tailwind-merge'
import { useTransitionNavigate } from '../context/TransitionContext'
import BackIcon from '../components/atom/CustomIcons'
import { apiRequest } from '../api/client'
import { useCBTStore } from '../data/store/useCBTStore'

const tipeLabelMap = {
  pg: 'Pilihan Ganda',
  'pg-kompleks': 'Pilihan Ganda Kompleks',
  isian: 'Isian Singkat',
  esai: 'Esai',
}

// ============================================================
// KONSTANTA ANIMASI
// ============================================================
const SYNC_STEPS = {
  5: 'Menyimpan Lembar Jawaban...',
  4: 'Mengaktifkan Koneksi WiFi...',
  3: 'Mengirim Jawaban ke Server...',
  2: 'Memverifikasi Jawaban...',
  1: 'Menyelesaikan Ujian...',
  0: 'Selesai!',
}

const SPLIT_X = '24vw'

export default function HasilUjianPage() {
  const transitionNavigate = useTransitionNavigate()
  const [searchParams] = useSearchParams()
  const sessionId = searchParams.get('session_id')
  const shouldAnimate = searchParams.get('animate') === '1'
  const userData = useCBTStore((state) => state.userData)
  // Hasil & detail jawaban hanya untuk staf; santri cukup melihat konfirmasi bahwa jawabannya terkirim
  const canSeeResult = ['super_admin', 'admin', 'guru'].includes(userData?.role)

  const [examResult, setExamResult] = useState({
    judul: 'Memuat Hasil...',
    label: '',
    namaSiswa: userData?.nama?.lengkap || '',
    totalSoal: 0,
    benar: 0,
    salah: 0,
    soalList: [],
  })

  useEffect(() => {
    async function loadResult() {
      if (!canSeeResult) return
      try {
        let targetSessionId = sessionId
        if (!targetSessionId) {
          const allRes = await apiRequest('/sessions/results.php')
          targetSessionId = allRes.data?.[0]?.session_id
        }
        if (!targetSessionId) return

        const res = await apiRequest(`/sessions/results.php?session_id=${targetSessionId}`)
        const info = res.data?.summary || {}
        const ans = res.data?.answers || []

        const soalList = ans.map((item, idx) => {
          const opts = item.options || []
          const isChoice = item.tipe === 'pg' || item.tipe === 'pg-kompleks'
          const selectedIds = Array.isArray(item.selected_option_ids) ? item.selected_option_ids.map(Number) : []
          const jawabanUserIndex = isChoice ? opts.findIndex((o) => selectedIds.includes(Number(o.id))) : null
          const kunciIndex = isChoice ? opts.findIndex((o) => Number(o.is_correct) === 1) : null

          let status = 'neutral'
          if (item.is_correct === 1 || item.is_correct === '1') status = 'benar'
          else if (item.is_correct === 0 || item.is_correct === '0') status = 'salah'

          return {
            id: item.question_id || idx + 1,
            nomor: idx + 1,
            tipe: tipeLabelMap[item.tipe] || item.tipe,
            poin: Number(item.max_poin) || 0,
            pertanyaan: item.pertanyaan,
            status,
            opsi: isChoice ? opts.map((o) => o.teks_opsi) : undefined,
            kunciIndex,
            jawabanUserIndex: jawabanUserIndex !== null && jawabanUserIndex >= 0 ? jawabanUserIndex : null,
            jawabanUser: item.answer_text || '',
          }
        })

        setExamResult({
          judul: info.judul || info.mapel || 'Hasil Ujian',
          label: `${info.tipe || 'STS'}-${info.kelas || 'XII'}/${String(info.tanggal || '2026').slice(0, 4)}`,
          namaSiswa: info.nama_santri || userData?.nama?.lengkap || '',
          totalSoal: soalList.length,
          benar: Number(info.jumlah_benar) || 0,
          salah: Number(info.jumlah_salah) || 0,
          soalList,
        })
      } catch {
        // biarkan animasi tetap selesai dengan aman
      }
    }
    loadResult()
  }, [sessionId, userData, canSeeResult])

  const [phase, setPhase] = useState(() => (shouldAnimate ? 'enter' : 'done'))
  const [countdown, setCountdown] = useState(5)

  // Layar penuh dipertahankan selama countdown, baru dilepas setelah animasi selesai
  useEffect(() => {
    if (phase === 'done' && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {})
    }
  }, [phase])

  // State Pilihan Soal Aktif (null = Tampilan Grid/List Soal)
  const [selectedSoalIndex, setSelectedSoalIndex] = useState(null)

  // Driver mesin fase
  useEffect(() => {
    if (phase === 'enter') {
      const t = setTimeout(() => setPhase('count'), 1000) // digit sampai tengah
      return () => clearTimeout(t)
    }
    if (phase === 'count') {
      if (countdown === 0) {
        const t = setTimeout(() => setPhase('exit'), 800) // jeda "Selesai!"
        return () => clearTimeout(t)
      }
      const t = setTimeout(() => setCountdown((c) => c - 1), 1000)
      return () => clearTimeout(t)
    }
    if (phase === 'exit') {
      const t = setTimeout(() => setPhase('done'), 1200) // tunggu reverse selesai
      return () => clearTimeout(t)
    }
  }, [phase, countdown])

  const tens = Math.floor(countdown / 10)
  const ones = countdown % 10
  const isSplit = phase === 'count'

  // Posisi digit per fase (side: 'left' | 'right')
  const digitAnimate = (side) => {
    if (phase === 'exit') {
      // Reverse: rapatkan ke tengah, lalu terlempar ke arah asal (atas/bawah)
      return {
        x: [null, 0, 0],
        y: side === 'left' ? [null, 0, '-120vh'] : [null, 0, '120vh'],
      }
    }
    return {
      x: isSplit ? (side === 'left' ? `-${SPLIT_X}` : SPLIT_X) : 0,
      y: 0,
    }
  }

  const digitTransition =
    phase === 'exit'
      ? { duration: 1, times: [0, 0.4, 1], ease: 'easeInOut' }
      : { type: 'spring', stiffness: 75, damping: 14 }

  const selectedSoal =
    selectedSoalIndex !== null ? examResult.soalList[selectedSoalIndex] : null

  return (
    <div className="relative w-full min-h-screen">
      {/* TAMPILAN 2a: SANTRI — hanya konfirmasi, tanpa nilai & detail jawaban */}
      {(phase === 'exit' || phase === 'done') && !canSeeResult && (
        <div className="flex flex-col items-center justify-between min-h-screen py-6 mx-auto font-sans select-none w-full max-w-xl px-4 bg-page text-ink md:p-6">
          <main className="flex flex-col items-center justify-center w-full gap-6 py-6 mx-auto my-auto text-center">
            <div className="flex items-center justify-center rounded-full size-20 bg-th-blue border-[1.2px] border-th-blue-dark">
              <i className="text-3xl fi fi-sr-check text-th-blue-darker -mb-1" />
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl font-bold font-title">Ujian Selesai</h1>
              <p className="text-base text-th-grey">
                Jazakumullahu khairan{userData?.nama?.panggilan ? `, ${userData.nama.panggilan}` : ''}. Jawaban Antum sudah terkirim dan tersimpan.
              </p>
            </div>
            <ButtonUni onClick={() => transitionNavigate('/semua-ujian')} className="px-8 py-4 text-sm font-bold gap-2 bg-primary">
              Kembali ke Semua Ujian <BackIcon className='size-6 -my-1'/>
            </ButtonUni>
          </main>
          <p className="text-sm font-light text-th-grey">
            CBT PTP ABU DZAR 2026 © | Rights are reserved.
          </p>
        </div>
      )}

      {/* TAMPILAN 2: HALAMAN HASIL (render saat exit, di belakang bg) */}
      {(phase === 'exit' || phase === 'done') && canSeeResult && (
        <div className="flex flex-col items-center justify-between min-h-screen py-6 mx-auto font-sans select-none w-3xl bg-page text-ink md:p-6">
          <main className="flex flex-col items-center justify-center w-full gap-6 py-6 mx-auto my-auto">
            {/* HEADER JUDUL UJIAN */}
            <div className="space-y-1 text-center">
              <p className="text-sm text-th-grey">
                {examResult.label}
              </p>
              <h1 className="text-lg font-medium text-ink">
                {examResult.judul}
              </h1>
            </div>

            {/* CARD STATISTIK HASIL */}
            <div className="flex w-full h-48 overflow-hidden rounded-2xl">
              {/* Info Santri */}
              <CardUni className="items-start justify-between h-full flex-2 rounded-none pl-4 pr-16">
                <StatusUni className="bg-transparent text-th-grey border-page">
                  Hasil Ujian
                </StatusUni>
                <p className="text-xl font-medium w-full">{examResult.namaSiswa}</p  >
              </CardUni>

              {/* Total Soal */}
              <CardUni className="justify-between flex-1 h-full rounded-none px-6 border-l-[1.2px] border-line">
                <p className="text-lg font-medium text-th-grey">Total Soal</p>
                <p className="text-[80px] font-semibold text-th-grey leading-[90%]">
                  {examResult.totalSoal}
                </p>
              </CardUni>

              {/* Benar */}
              <CardUni className="justify-between flex-1 h-full rounded-none px-6 border-l-[1.2px] border-line">
                <p className="text-lg font-medium text-th-grey">Benar</p>
                <span className="flex bg-linear-180 from-th-blue to-th-blue-dark bg-clip-text">
                  <p className="text-[80px] font-semibold text-transparent leading-[90%]">
                    {examResult.benar}
                  </p>
                </span>
              </CardUni>

              {/* Salah */}
              <CardUni className="justify-between flex-1 h-full rounded-none px-6 border-l-[1.2px] border-line">
                <p className="text-lg font-medium text-th-grey">Salah</p>
                <span className="flex bg-linear-180 from-th-rose to-th-rose-dark bg-clip-text">
                  <p className="text-[80px] font-semibold text-transparent leading-[90%]">
                    {examResult.salah}
                  </p>
                </span>
              </CardUni>
            </div>

            {/* CARD GRID SEMUA SOAL / DETAIL */}
            <div className={twMerge('w-full bg-primary rounded-2xl p-6 shadow-xs', selectedSoalIndex && 'h-100')}>
              {selectedSoalIndex === null ? (
                /* GRID LIST SELURUH SOAL */
                <div className="grid grid-cols-9 gap-1">
                  {examResult.soalList.map((soal) => {
                    let bgStyle = 'bg-primary border-line text-th-grey'
                    if (soal.status === 'benar') {
                      bgStyle = 'bg-th-blue text-th-blue-darker border-th-blue-dark'
                    } else if (soal.status === 'salah') {
                      bgStyle = 'bg-th-rose text-th-rose-darker border-th-rose-dark'
                    }

                    return (
                      <button
                        key={soal.id}
                        onClick={() => setSelectedSoalIndex(soal.id - 1)}
                        className={`w-full aspect-square rounded-lg text-base font-semibold flex items-center justify-center border transition-all cursor-pointer ${bgStyle}`}
                      >
                        {soal.nomor}
                      </button>
                    )
                  })}
                </div>
              ) : (
                /* DETAIL SOAL YANG DIKLIK */
                <div className="flex flex-col h-full gap-6">
                  {/* Header Detail Soal & Tombol Kembali ke Grid */}
                  <div className="flex items-center justify-between">
                    <div className={`size-12 rounded-lg border-[1.2px] border-line flex items-center justify-center text-sm text-ink ${selectedSoal.status === "benar" ? 'bg-th-blue border-th-blue-dark text-th-blue-darker' : selectedSoal.status === "salah" ? 'bg-th-rose border-th-rose-dark text-th-rose-darker' : 'border-th-offgrey text-th-grey'}`}>
                      {selectedSoal.nomor}
                    </div>
                    <button
                      onClick={() => setSelectedSoalIndex(null)}
                      className="size-12 rounded-lg border-[1.2px] border-th-offgrey flex items-center justify-center text-th-grey cursor-pointer"
                      title="Kembali ke Grid Soal"
                    >
                      <i className="-mb-1 text-sm fi fi-rr-angle-left" />
                    </button>
                  </div>

                  <div className="flex flex-col h-full gap-12">
                    <div className="flex flex-col gap-4">
                      {/* Kategori & Poin */}
                      <div>
                        <p className="text-xs font-medium tracking-wide text-th-grey">
                          {selectedSoal.tipe} • {selectedSoal.poin} Poin
                        </p>
                      </div>
                      {/* Pertanyaan */}
                      <h2 className="text-lg font-medium leading-relaxed text-ink">
                        {selectedSoal.pertanyaan}
                      </h2>
                    </div>

                    {/* Jawaban */}
                    {selectedSoal.opsi ? (
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        {selectedSoal.opsi.map((opsiText, optIdx) => {
                          const isUserChoice = selectedSoal.jawabanUserIndex === optIdx
                          const isCorrectKey = selectedSoal.kunciIndex === optIdx
                          let status
                          if (selectedSoal.status === 'benar' && isUserChoice) status = 'correct'
                          else if (selectedSoal.status === 'salah') {
                            if (isUserChoice) status = 'wrong'
                            else if (isCorrectKey) status = 'correct'
                          }
                          return (
                            <ExamOption
                              key={optIdx}
                              label={String.fromCharCode(65 + optIdx)}
                              status={status}
                              disabled
                            >
                              {opsiText}
                            </ExamOption>
                          )
                        })}
                      </div>
                    ) : (
                      /* Isian Singkat / Esai → ExamInput read-only */
                      <div className="w-full h-full">
                        <ExamInput
                          value={selectedSoal.jawabanUser || ''}
                          placeholder="Antum tidak menjawab soal ini"
                          className="h-full min-h-0"
                          readOnly
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* TOMBOL KEMBALI KE BERANDA */}
            <ButtonUni onClick={() => transitionNavigate('/semua-ujian')} className="px-8 py-4 text-sm font-bold gap-2 bg-primary">
              Kembali ke Semua Ujian <BackIcon className='size-6 -my-1'/>
            </ButtonUni>
          </main>

          {/* FOOTER COPYRIGHT */}
          <p className="text-sm font-light text-th-grey">
            CBT PTP ABU DZAR 2026 © | Rights are reserved.
          </p>
        </div>
      )}

      {/* TAMPILAN 1: OVERLAY LOADING ANIMASI */}
      {phase !== 'done' && (
        <>
          {/* Layer BG — mulai solid (handoff dari overlay Theme), fade out saat exit untuk reveal hasil */}
          <motion.div
            className="fixed inset-0 z-40 bg-primary"
            initial={{ opacity: 1 }}
            animate={{ opacity: phase === 'exit' ? 0 : 1 }}
            transition={
              phase === 'exit'
                ? { delay: 0.35, duration: 0.8, ease: 'easeInOut' }
                : { duration: 0 }
            }
          />

          {/* Layer konten (digits + loading info) */}
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden select-none">
            {/* Baris digits — info di tengahnya (absolute) */}
            <div className="relative flex items-center justify-center">
              {/* Digit 1 (puluhan) — turun dari atas → geser ke kiri */}
              <motion.div
                initial={{ y: '-120vh', x: 0 }}
                animate={digitAnimate('left')}
                transition={digitTransition}
                className="flex justify-center w-28 overflow-hidden"
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={tens}
                    initial={{ y: 120, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -120, opacity: 0 }}
                    transition={{ duration: 1, ease: 'backInOut' }}
                    className="text-[130px] font-bold leading-none flex bg-linear-180 from-th-blue to-th-blue-dark bg-clip-text"
                  >
                    <span className="text-transparent">{tens}</span>
                  </motion.span>
                </AnimatePresence>
              </motion.div>

              {/* Loading info — DI ANTARA kedua digit */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{
                  opacity: isSplit ? 1 : 0,
                  scale: isSplit ? 1 : 0.85,
                }}
                transition={{ duration: 0.4, ease: 'easeOut', delay: isSplit ? 0.15 : 0 }}
                className="absolute  flex flex-col items-center justify-center gap-4 pointer-events-none w-90"
              >
                {/* Spinner */}
                <div className="relative flex items-center justify-center">
                  <div className="border-4 rounded-full size-16 border-th-blue/20 border-t-th-blue animate-spin" />
                  <i className="absolute text-xl fi fi-rr-cloud-upload text-th-blue" />
                </div>

                {/* Teks status — crossfade tiap detik */}
                <AnimatePresence mode="wait">
                  <motion.p
                    key={countdown}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.25 }}
                    className="text-lg font-medium text-center text-th-grey"
                  >
                    {SYNC_STEPS[countdown]}
                  </motion.p>
                </AnimatePresence>
              </motion.div>

              {/* Digit 2 (satuan) — naik dari bawah → geser ke kanan */}
              <motion.div
                initial={{ y: '120vh', x: 0 }}
                animate={digitAnimate('right')}
                transition={digitTransition}
                className="flex justify-center w-28 overflow-hidden"
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={ones}
                    initial={{ y: 120, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -120, opacity: 0 }}
                    transition={{ duration: 1, ease: 'backInOut' }}
                    className="text-[130px] font-black leading-none flex bg-linear-180 from-th-blue to-th-blue-dark bg-clip-text"
                  >
                    <span className='text-transparent'>{ones}</span>
                  </motion.span>
                </AnimatePresence>
              </motion.div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
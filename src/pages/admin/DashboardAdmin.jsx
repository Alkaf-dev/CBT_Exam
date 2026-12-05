import { useEffect, useState } from 'react'
import { ExamCard } from '../../components/ExamCards'
import { useCBTStore } from '../../data/store/useCBTStore'
import { useTransitionNavigate } from '../../context/TransitionContext'
import { apiRequest } from '../../api/client'
import { useAdminSummary } from '../../hooks/useAdminSummary'

const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// Ujian aktif yang jam selesainya sudah lewat diperlakukan sebagai "berakhir"
const isEnded = (ex) => ex.status === 'selesai' || (ex.status === 'aktif' && Number(ex.detik_menuju_selesai) < 0)

function StatTile({ label, value, hint, icon, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex h-36 cursor-pointer flex-col justify-between rounded-2xl border border-line bg-primary p-5 text-left transition-colors hover:border-th-blue-dark hover:bg-th-blue/10 focus-visible:outline-2 focus-visible:outline-th-blue-dark"
    >
      <span className="flex w-full items-center justify-between text-sm font-medium text-th-grey">
        {label}
        <i className={`fi ${icon} text-base text-th-offgrey group-hover:text-th-blue-dark`} aria-hidden="true" />
      </span>
      <span className="flex items-end justify-between gap-2">
        <span className="text-5xl font-semibold leading-none text-ink">{value ?? '–'}</span>
        <span className="flex items-center gap-1 text-xs text-th-grey opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          {hint} <i className="fi fi-rr-arrow-right text-[10px]" aria-hidden="true" />
        </span>
      </span>
    </button>
  )
}

function DashboardAdmin() {
  const [time, setTime] = useState(new Date())
  const [exams, setExams] = useState([])
  const userData = useCBTStore((state) => state.userData)
  const transitionNavigate = useTransitionNavigate()
  const summary = useAdminSummary()
  const canActivate = userData?.role === 'super_admin'

  useEffect(() => {
    apiRequest('/exams/manage.php').then((res) => setExams(res.data || [])).catch(() => {})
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
  const formattedDate = time.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
  const adminName = userData?.nama?.lengkap || 'Administrator'
  const todayStr = localDate(time)

  // Daftar tugas: hanya yang jumlahnya > 0, urut dari yang paling mendesak
  const s = summary || {}
  const tasks = [
    s.ujian_berlangsung > 0 && {
      key: 'pantau', tone: 'info', icon: 'fi-rr-screen', count: s.ujian_berlangsung,
      text: 'ujian sedang berlangsung', action: 'Pantau', to: '/admin/pantau-ujian',
    },
    s.santri_suspend > 0 && {
      key: 'suspend', tone: 'danger', icon: 'fi-rr-lock', count: s.santri_suspend,
      text: 'santri tersuspend dan menunggu diaktifkan', action: 'Tinjau', to: '/admin/daftar-siswa?status=suspended',
    },
    s.reset_password > 0 && {
      key: 'reset', tone: 'danger', icon: 'fi-rr-key', count: s.reset_password,
      text: 'permintaan reset password', action: 'Proses', to: '/admin/user',
    },
    s.perlu_koreksi > 0 && {
      key: 'koreksi', tone: 'warning', icon: 'fi-rr-pen-clip', count: s.perlu_koreksi,
      text: 'jawaban esai/isian perlu dikoreksi', action: 'Koreksi', to: '/admin/daftar-ujian?status=koreksi',
    },
    s.draft_siap_aktivasi > 0 && {
      key: 'aktivasi', tone: 'warning', icon: 'fi-rr-calendar-clock', count: s.draft_siap_aktivasi,
      text: canActivate ? 'ujian sudah ada soalnya, siap diaktivasi' : 'ujian menunggu aktivasi Super Admin',
      action: canActivate ? 'Aktivasi' : 'Lihat', to: '/admin/daftar-ujian?status=draft',
    },
    s.draft_tanpa_soal > 0 && {
      key: 'soal', tone: 'neutral', icon: 'fi-rr-document', count: s.draft_tanpa_soal,
      text: 'ujian belum memiliki soal', action: 'Isi Soal', to: '/admin/daftar-ujian?status=draft',
    },
  ].filter(Boolean)

  const toneClass = {
    danger: 'bg-th-rose/25 text-th-rose-darker',
    warning: 'bg-th-yellow/40 text-ink',
    info: 'bg-th-blue/30 text-th-blue-darker',
    neutral: 'bg-page text-th-grey',
  }

  const quickActions = [
    { label: 'Buat Ujian', icon: 'fi-rr-plus', to: '/admin/daftar-ujian?buat=1' },
    { label: 'Impor Soal', icon: 'fi-rr-file-import', to: '/admin/daftar-ujian?impor=1' },
    { label: 'Tambah Santri', icon: 'fi-rr-user-add', to: '/admin/daftar-siswa?tambah=1', manager: true },
    { label: 'Pantau Ujian', icon: 'fi-rr-screen', to: '/admin/pantau-ujian' },
  ].filter((a) => !a.manager || s.bisa_kelola_akun)

  const todayExams = exams
    .filter((ex) => String(ex.tanggal).slice(0, 10) === todayStr || (ex.status === 'aktif' && !isEnded(ex)))
    .map((ex) => ({
      ...ex,
      mapel: [ex.mapel || ex.judul, ex.tipe, ex.kelas && `Kelas ${ex.kelas}`].filter(Boolean).join(' · '),
      actionLabel: ex.status === 'aktif' && !isEnded(ex)
        ? 'Pantau'
        : isEnded(ex)
          ? (Number(ex.perlu_koreksi) > 0 ? `Koreksi (${ex.perlu_koreksi})` : 'Lihat Hasil')
          : 'Kelola Soal',
    }))

  const handleOpenExam = (exam) => {
    if (exam.status === 'aktif' && !isEnded(exam)) {
      transitionNavigate(`/admin/pantau-ujian?exam=${exam.id}`)
      return
    }
    if (isEnded(exam) && Number(exam.perlu_koreksi) > 0) {
      transitionNavigate(`/admin/daftar-ujian/${exam.id}/koreksi`)
      return
    }
    const tab = exam.status === 'draft' ? 'pertanyaan' : 'jawaban'
    transitionNavigate(`/admin/daftar-ujian/${exam.id}?tab=${tab}`)
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <span className="flex flex-col">
          <p className="text-lg font-medium text-th-gray">{formattedDate}</p>
          <h1 className="font-title text-4xl font-bold">
            {greeting}, {adminName}
          </h1>
        </span>
        <span className="text-5xl font-light text-th-grey" aria-label={`Pukul ${hours}.${minutes}`}>
          {hours} : {minutes}
        </span>
      </div>

      <div className="flex flex-col gap-11">
        <nav aria-label="Aksi cepat" className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {quickActions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={() => transitionNavigate(a.to)}
              className="flex h-14 cursor-pointer items-center gap-3 rounded-2xl border border-line bg-primary px-5 text-sm font-medium text-ink transition-colors hover:border-th-blue-dark hover:bg-th-blue/10"
            >
              <span className="flex size-8 items-center justify-center rounded-lg bg-th-blue/30 text-th-blue-darker">
                <i className={`fi ${a.icon} text-sm`} aria-hidden="true" />
              </span>
              {a.label}
            </button>
          ))}
        </nav>

        <section aria-labelledby="judul-tindakan" className="flex flex-col gap-4">
          <h2 id="judul-tindakan" className="text-2xl font-medium">Perlu Tindakan</h2>
          {!summary ? (
            <p className="text-sm text-th-grey">Memuat...</p>
          ) : tasks.length === 0 ? (
            <div className="flex items-center gap-3 rounded-2xl border border-dashed border-line px-5 py-6 text-th-grey">
              <i className="fi fi-rr-check-circle text-xl text-th-green-dark" aria-hidden="true" />
              Semua beres. Tidak ada yang menunggu tindakan.
            </div>
          ) : (
            <ul className="flex flex-col overflow-hidden rounded-2xl border border-line bg-primary">
              {tasks.map((t) => (
                <li key={t.key} className="border-b border-line last:border-b-0">
                  <button
                    type="button"
                    onClick={() => transitionNavigate(t.to)}
                    className="flex w-full cursor-pointer items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-page"
                  >
                    <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${toneClass[t.tone]}`}>
                      <i className={`fi ${t.icon}`} aria-hidden="true" />
                    </span>
                    <span className="flex-1 text-sm">
                      <b className="text-base">{t.count}</b> {t.text}
                    </span>
                    <span className="flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-th-grey">
                      {t.action} <i className="fi fi-rr-arrow-right text-[10px]" aria-hidden="true" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Statistik" className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <StatTile label="Total ujian" value={summary?.total_ujian} icon="fi-rr-clipboard" hint="Daftar ujian" onClick={() => transitionNavigate('/admin/daftar-ujian')} />
          <StatTile label="Sedang berlangsung" value={summary?.ujian_berlangsung} icon="fi-rr-screen" hint="Pantau" onClick={() => transitionNavigate('/admin/pantau-ujian')} />
          <StatTile label="Perlu koreksi" value={summary?.perlu_koreksi} icon="fi-rr-pen-clip" hint="Koreksi" onClick={() => transitionNavigate('/admin/daftar-ujian?status=koreksi')} />
          <StatTile label="Pelanggaran hari ini" value={summary?.pelanggaran_hari_ini} icon="fi-rr-shield-exclamation" hint="Pantau" onClick={() => transitionNavigate('/admin/pantau-ujian')} />
        </section>

        <section className="flex flex-col gap-6">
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
        </section>
      </div>
    </>
  )
}

export default DashboardAdmin

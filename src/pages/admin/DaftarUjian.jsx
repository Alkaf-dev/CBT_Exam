import { useEffect, useRef, useState } from 'react'
import * as XLSX from 'xlsx'
import { ExamCard } from '../../components/ExamCards'
import { ButtonUni } from '../../components/atom/Button'
import { SearchBar } from '../../components/atom/SearchBar'
import { CardUni } from '../../components/atom/Card'
import { useTransitionNavigate } from '../../context/TransitionContext'
import { apiRequest } from '../../api/client'
import { useCBTStore } from '../../data/store/useCBTStore'
import { isManagerRole } from '../../data/roles'

const inputClassName =
  'h-10 w-full rounded-lg border-[1.2px] border-line bg-primary px-3 text-sm text-th-grey outline-none focus:border-th-grey'

function normalizeTipeSoal(rawTipe) {
  const t = String(rawTipe || '').trim().toLowerCase()
  if (t.includes('kompleks')) return 'pg-kompleks'
  if (t.includes('isian')) return 'isian'
  if (t.includes('esai') || t.includes('essay')) return 'esai'
  return 'pg'
}

async function parseSoalExcel(file) {
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })
  const firstSheetName = workbook.SheetNames.at(0)
  const worksheet = workbook.Sheets[firstSheetName]
  const rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: '' })

  const parsedQuestions = []

  for (const rawRow of rawRows) {
    // Bersihkan spasi pada semua nama kolom header Excel
    const row = {}
    for (const [key, val] of Object.entries(rawRow)) {
      row[String(key).trim().toLowerCase()] = val
    }

    const pertanyaan = String(row['pertanyaan'] || '').trim()
    if (!pertanyaan) continue

    const tipe = normalizeTipeSoal(row['tipe'])
    const poin = Number(row['nilai'] || row['poin'] || 1) || 1
    const gambar = String(row['gambar'] || '').trim() || null
    const rawKunci = String(row['kunci'] || '').trim()

    if (tipe === 'pg' || tipe === 'pg-kompleks') {
      const opsiMap = {
        A: String(row['a'] ?? '').trim(),
        B: String(row['b'] ?? '').trim(),
        C: String(row['c'] ?? '').trim(),
        D: String(row['d'] ?? '').trim(),
        E: String(row['e'] ?? '').trim(),
      }

      const opsiList = Object.values(opsiMap).filter((val) => val !== '')

      let kunciValue
      if (tipe === 'pg') {
        const huruf = rawKunci.toUpperCase()
        kunciValue = opsiMap[huruf] || rawKunci
      } else {
        const hurufList = rawKunci
          .split(',')
          .map((h) => h.trim().toUpperCase())
          .filter(Boolean)
        kunciValue = hurufList
          .map((h) => opsiMap[h] || h)
          .filter((val) => val !== '')
      }

      parsedQuestions.push({
        tipe,
        pertanyaan,
        gambar,
        opsi: opsiList,
        kunci: kunciValue,
        poin,
      })
    } else {
      parsedQuestions.push({
        tipe,
        pertanyaan,
        gambar,
        opsi: [],
        kunci: rawKunci,
        poin,
      })
    }
  }

  return parsedQuestions
}

function ExamRegistrationPopup({ mode, isSuperAdmin, subjects, classes, teachers = [], onClose, onConfirm }) {
  const [selectedFile, setSelectedFile] = useState(null)
  const [fileName, setFileName] = useState('')
  const [fileError, setFileError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [subjectId, setSubjectId] = useState('')
  const [teacherId, setTeacherId] = useState('')
  const [classId, setClassId] = useState('')
  const [tipe, setTipe] = useState('STS')
  const fileInputRef = useRef(null)

  useEffect(() => {
    const syncDefaults = async () => {
      if (subjects.length > 0 && !subjectId) setSubjectId(String(subjects[0].id))
      if (classes.length > 0 && !classId) setClassId(String(classes[0].id))
      if (teachers.length > 0 && !teacherId) setTeacherId(String(teachers[0].id))
    }
    syncDefaults()
  }, [subjects, classes, teachers, subjectId, classId, teacherId])

  if (!mode) return null

  const handleConfirm = async () => {
    if (mode === 'import' && !selectedFile) {
      setFileError('Pilih file .xlsx terlebih dahulu.')
      return
    }

    setIsSubmitting(true)
    setFileError('')

    try {
      let importedQuestions = []
      if (mode === 'import' && selectedFile) {
        importedQuestions = await parseSoalExcel(selectedFile)
        if (importedQuestions.length === 0) {
          setFileError('File Excel kosong atau format kolom tidak sesuai template.')
          setIsSubmitting(false)
          return
        }
      }

      const mapelObj = subjects.find((s) => String(s.id) === String(subjectId))
      const kelasObj = classes.find((c) => String(c.id) === String(classId))

      await onConfirm(
        {
          subject_id: Number(subjectId),
          teacher_id: teacherId ? Number(teacherId) : undefined,
          class_ids: classId ? [Number(classId)] : [],
          tipe,
          judul: `${tipe} ${mapelObj?.name || 'Ujian'} Kelas ${kelasObj?.name || ''}`.trim(),
          durasi: 90,
          status: 'draft',
        },
        importedQuestions
      )
    } catch (err) {
      setFileError(err.message || 'Gagal memproses file Excel.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <CardUni
        role="dialog"
        aria-modal="true"
        aria-labelledby="exam-registration-title"
        className="w-full max-w-md shadow-xl p-0 h-max"
      >
        <header className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
          <h2 id="exam-registration-title" className="text-lg font-medium">
            Registrasi Ujian
          </h2>
          {mode === 'import' && (
            <a
              href="/template-soal-ujian.xlsx"
              download
              className="flex shrink-0 items-center gap-2 text-sm text-th-blue-dark font-medium"
            >
              Download Template
              <i className="fi fi-rr-file-download" aria-hidden="true" />
            </a>
          )}
        </header>

        <div className="flex flex-col gap-3 p-6">
          <label className="flex flex-col gap-2 text-sm text-th-grey">
            Mata Pelajaran
            <select
              value={subjectId}
              disabled={!isSuperAdmin && subjects.length <= 1}
              onChange={(e) => setSubjectId(e.target.value)}
              className={inputClassName}
            >
              {subjects.length > 0 ? (
                subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))
              ) : (
                <option value="">Belum ada mata pelajaran</option>
              )}
            </select>
          </label>

          <label className="flex flex-col gap-2 text-sm text-th-grey">
            Guru Pengampu
            <select
              value={teacherId}
              disabled={!isSuperAdmin}
              onChange={(e) => setTeacherId(e.target.value)}
              className={inputClassName}
            >
                {teachers.length > 0 ? (
                  teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nama_lengkap || t.name}
                    </option>
                  ))
                ) : (
                  <option value="">Memuat guru...</option>
                )}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-2 text-sm text-th-grey">
              Kelas
              <select value={classId} onChange={(e) => setClassId(e.target.value)} className={inputClassName}>
                {classes.length > 0 ? (
                  classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Kelas {c.name}
                    </option>
                  ))
                ) : (
                  <option value="">Memuat kelas...</option>
                )}
              </select>
            </label>
            <label className="flex flex-col gap-2 text-sm text-th-grey">
              Ujian
              <select value={tipe} onChange={(e) => setTipe(e.target.value)} className={inputClassName}>
                <option value="STS">STS</option>
                <option value="SAS">SAS</option>
                <option value="UH">UH</option>
              </select>
            </label>
          </div>

          <p className="rounded-lg bg-page px-3 py-2 text-xs text-th-grey">
            Ujian disimpan sebagai <b>Draft</b>. Jadwal (tanggal &amp; sesi jam) dan aktivasi ujian diatur oleh Super Admin lewat tombol <b>Aktivasi</b> di halaman Daftar Ujian.
          </p>

          {mode === 'import' && (
            <div className="relative h-10 flex items-center justify-center">
              <input
                ref={fileInputRef}
                id="exam-import-file"
                type="file"
                accept=".xlsx"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0] || null
                  setSelectedFile(file)
                  setFileName(file?.name || '')
                  setFileError('')
                }}
              />
              <label
                htmlFor="exam-import-file"
                className={`flex h-full w-full min-w-0 cursor-pointer items-center rounded-lg border px-3 text-sm ${
                  fileName
                    ? 'justify-start border-th-grey pr-10 text-th-grey'
                    : 'justify-center gap-2 border-th-rose-dark text-th-rose-dark'
                }`}
              >
                {fileName ? (
                  <span className="truncate">{fileName}</span>
                ) : (
                  <>
                    <i className="fi fi-rs-clip text-base" aria-hidden="true" />
                    <span>Import File (.xlsx)</span>
                  </>
                )}
              </label>
              {fileName ? (
                <button
                  type="button"
                  aria-label="Hapus file"
                  onClick={() => {
                    setSelectedFile(null)
                    setFileName('')
                    setFileError('')
                    if (fileInputRef.current) fileInputRef.current.value = ''
                  }}
                  className="absolute flex right-3 text-th-grey"
                >
                  <i className="fi fi-rr-cross-small text-base" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          )}
          {fileError && (
            <p role="alert" className="-mt-2 text-xs text-th-rose-darker">
              {fileError}
            </p>
          )}
        </div>
        <div className="grid grid-cols-3 gap-3 py-4 px-6 border-t border-th-offgrey">
          <ButtonUni
            type="button"
            onClick={onClose}
            className="border border-line bg-transparent py-2 h-11 text-xs text-th-grey transition-colors hover:bg-page"
          >
            Batal
          </ButtonUni>
          <ButtonUni
            type="button"
            disabled={isSubmitting}
            onClick={handleConfirm}
            className="col-span-2 bg-th-blue py-2 h-11 text-xs font-bold text-th-blue-darker transition-opacity hover:opacity-90"
          >
            {isSubmitting ? 'Memproses...' : 'Buat'}
          </ButtonUni>
        </div>
      </CardUni>
    </div>
  )
}

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft', desc: 'Belum tampil ke santri' },
  { value: 'aktif', label: 'Aktif', desc: 'Bisa dikerjakan sesuai jadwal' },
  { value: 'selesai', label: 'Selesai', desc: 'Ditutup, siap dikoreksi' },
]

// Urutkan kelas menurut tingkat (VII, VIII, IX, X, XI, XII), lalu rombel (A, B)
const ROMAWI = { I: 1, V: 5, X: 10 }
const tingkatKelas = (name) => {
  const r = String(name).trim().split(/\s+/)[0].toUpperCase()
  if (!/^[IVX]+$/.test(r)) return Number.parseInt(r, 10) || 99
  return [...r].reduce((sum, ch, i, arr) => (ROMAWI[ch] < (ROMAWI[arr[i + 1]] || 0) ? sum - ROMAWI[ch] : sum + ROMAWI[ch]), 0)
}
const compareKelas = (a, b) => tingkatKelas(a.name) - tingkatKelas(b.name) || String(a.name).localeCompare(String(b.name))

const filterSelectClass = 'h-10 rounded-lg border border-line bg-primary px-3 text-sm text-th-grey outline-none focus:border-th-grey'

// Baris filter berbentuk chip; semua chip berukuran sama agar rapi & simetris
function FilterChips({ label, value, onChange, options }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <span className="w-16 shrink-0 pt-2 text-sm font-medium text-th-grey">{label}</span>
      <div role="group" aria-label={`Filter ${label.toLowerCase()}`} className="flex flex-wrap gap-2">
        {options.map((o) => {
          const active = value === o.value
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(o.value)}
              title={o.label}
              className={`h-9 w-28 cursor-pointer truncate rounded-full border px-3 text-sm transition-colors ${
                active
                  ? 'border-th-blue-dark bg-th-blue font-medium text-th-blue-darker'
                  : 'border-line bg-primary text-th-grey hover:bg-page'
              }`}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// Aktivasi ujian (status, tanggal, sesi jam) — khusus Super Admin
function ExamActivationDialog({ exam, onClose, onSaved }) {
  const [status, setStatus] = useState(exam.status || 'draft')
  const [tanggal, setTanggal] = useState(String(exam.tanggal || '').slice(0, 10) || new Date().toISOString().slice(0, 10))
  const [jamMulai, setJamMulai] = useState(String(exam.jam_mulai || '07:30').slice(0, 5))
  const [jamSelesai, setJamSelesai] = useState(String(exam.jam_selesai || '09:30').slice(0, 5))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSave = async (event) => {
    event.preventDefault()
    if (!tanggal || !jamMulai || !jamSelesai) {
      setError('Tanggal dan sesi jam wajib diisi.')
      return
    }
    if (jamSelesai <= jamMulai) {
      setError('Jam selesai harus setelah jam mulai.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await apiRequest('/exams/manage.php', {
        method: 'PUT',
        body: { id: exam.id, status, tanggal, jam_mulai: jamMulai, jam_selesai: jamSelesai },
      })
      onSaved(`Aktivasi "${exam.mapel || exam.judul}" disimpan: ${STATUS_OPTIONS.find((o) => o.value === status)?.label}, ${tanggal} ${jamMulai}–${jamSelesai}.`)
    } catch (err) {
      setError(err.message || 'Gagal menyimpan aktivasi.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-sm"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}
    >
      <CardUni role="dialog" aria-modal="true" aria-labelledby="activation-title" className="h-max w-full max-w-md p-0 shadow-xl">
        <form onSubmit={handleSave}>
          <header className="border-b border-line px-6 py-4">
            <h2 id="activation-title" className="text-lg font-medium">Aktivasi Ujian</h2>
            <p className="text-sm text-th-grey">{exam.mapel || exam.judul}{exam.kelas ? ` · Kelas ${exam.kelas}` : ''} · {exam.tipe}</p>
          </header>

          <div className="flex flex-col gap-4 p-6">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm text-th-grey">Status</legend>
              <div className="grid grid-cols-3 gap-2" role="radiogroup">
                {STATUS_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={status === o.value}
                    onClick={() => setStatus(o.value)}
                    className={`cursor-pointer rounded-xl border p-2.5 text-left transition-all ${status === o.value ? 'border-2 border-th-blue-dark bg-th-blue/20' : 'border-line hover:bg-page'}`}
                  >
                    <p className="text-sm font-semibold">{o.label}</p>
                    <p className="text-[11px] leading-tight text-th-grey">{o.desc}</p>
                  </button>
                ))}
              </div>
            </fieldset>

            <label className="flex flex-col gap-2 text-sm text-th-grey">
              Tanggal
              <input type="date" required value={tanggal} onChange={(e) => setTanggal(e.target.value)} className={inputClassName} />
            </label>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm text-th-grey">Sesi Jam</legend>
              <div className="flex items-center gap-2">
                <input type="time" required aria-label="Jam mulai" value={jamMulai} onChange={(e) => setJamMulai(e.target.value)} className={inputClassName} />
                <span className="h-px w-3 shrink-0 bg-th-offgrey" />
                <input type="time" required aria-label="Jam selesai" value={jamSelesai} onChange={(e) => setJamSelesai(e.target.value)} className={inputClassName} />
              </div>
            </fieldset>

            {status === 'aktif' && (
              <p className="rounded-lg bg-page px-3 py-2 text-xs text-th-grey">
                Santri di kelas tujuan bisa mulai mengerjakan pada tanggal & sesi jam di atas.
              </p>
            )}
            {error && <p role="alert" className="text-sm text-th-rose-darker">{error}</p>}
          </div>

          <footer className="flex gap-2 border-t border-line px-6 py-4">
            <ButtonUni type="button" onClick={onClose} disabled={saving} className="flex-1 border border-line bg-transparent text-th-grey">Batal</ButtonUni>
            <ButtonUni type="submit" disabled={saving} className="flex-[2] bg-th-blue text-th-blue-darker">{saving ? 'Menyimpan...' : 'Simpan Aktivasi'}</ButtonUni>
          </footer>
        </form>
      </CardUni>
    </div>
  )
}

function DaftarUjian() {
  const [popupMode, setPopupMode] = useState(null)
  const [statusFilter, setStatusFilter] = useState('Semua')
  const [activationTarget, setActivationTarget] = useState(null)
  const [notice, setNotice] = useState('')
  const [showAllExams, setShowAllExams] = useState(false)
  const [exams, setExams] = useState([])
  const [subjects, setSubjects] = useState([])
  const [classes, setClasses] = useState([])
  const [teachers, setTeachers] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [tipeFilter, setTipeFilter] = useState('Semua')
  const [kelasFilter, setKelasFilter] = useState('Semua')
  const transitionNavigate = useTransitionNavigate()
  const userData = useCBTStore((state) => state.userData)
  // Super Admin & Admin = pengelola
  const isSuperAdmin = isManagerRole(userData?.role)
  // Aktivasi & jadwal ujian hanya oleh Super Admin
  const canActivate = userData?.role === 'super_admin'

  const loadData = async () => {
    const [resExams, resMaster] = await Promise.all([
      apiRequest('/exams/manage.php'),
      apiRequest('/academic/master.php'),
    ])
    setExams(resExams.data || [])
    setSubjects(resMaster.data?.subjects || [])
    setClasses(resMaster.data?.classes || [])
    setTeachers(resMaster.data?.teachers || [])
  }

  useEffect(() => {
    const init = async () => {
      await loadData()
    }
    init()
  }, [])

  const formatExamItem = (ex) => ({
    ...ex,
    examLabel: `${ex.tipe}-${ex.kode}-${ex.kelas || '12'}-${String(ex.tanggal).slice(0, 4)}-Semester ${ex.semester}`,
    actionLabel:
      ex.status === 'draft'
        ? 'Kelola Soal'
        : ex.status === 'aktif'
          ? 'Lihat Progress'
          : 'Koreksi Jawaban',
  })

  const filteredExams = exams.filter((e) => {
    const cocokNama =
      (e.mapel || '').toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
      (e.judul || '').toLowerCase().includes(searchQuery.trim().toLowerCase())
    const cocokTipe = tipeFilter === 'Semua' || e.tipe === tipeFilter
    const cocokKelas =
      kelasFilter === 'Semua' ||
      (e.kelas || '').split(',').map((k) => k.trim()).includes(kelasFilter)

    const cocokStatus = statusFilter === 'Semua' || e.status === statusFilter

    return cocokNama && cocokTipe && cocokKelas && cocokStatus
  })

  const activeExams = filteredExams.filter((e) => e.status === 'aktif').map(formatExamItem)
  const rawOtherExams = filteredExams.filter((e) => e.status !== 'aktif').map(formatExamItem)
  const otherExams = showAllExams ? rawOtherExams : rawOtherExams.slice(0, 4)

  const openExamEditor = (exam) => {
    const tab = exam.status === 'draft' || exam.actionLabel === 'Kelola Soal' ? 'pertanyaan' : 'jawaban'
    transitionNavigate(`/admin/daftar-ujian/${exam.id}?tab=${tab}`)
  }

  const createExam = async (payload, importedQuestions = []) => {
    const res = await apiRequest('/exams/manage.php', { method: 'POST', body: payload })
    const newExamId = res.data.id

    if (importedQuestions.length > 0) {
      await apiRequest('/exams/questions.php', {
        method: 'POST',
        body: {
          exam_id: newExamId,
          questions: importedQuestions,
        },
      })
    }

    setPopupMode(null)
    transitionNavigate(`/admin/daftar-ujian/${newExamId}?tab=pertanyaan`)
  }

  return (
    <>
      <header className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <h1 className="shrink-0 text-4xl font-bold font-title">Daftar Ujian</h1>
        <div className="flex flex-wrap items-center gap-2">
          <ButtonUni
            type="button"
            onClick={() => setPopupMode('create')}
            className="h-10 gap-4 text-th-grey text-sm bg-primary border-th-offgrey border"
          >
            <i className="fi fi-rr-plus text-base" aria-hidden="true" />
            Buat Soal Ujian
          </ButtonUni>
          <ButtonUni
            type="button"
            onClick={() => setPopupMode('import')}
            className="h-10 gap-4 text-th-blue-darker text-sm border border-th-blue-dark"
          >
            <i className="fi fi-rr-file-import text-base" aria-hidden="true" />
            Impor Soal Ujian
          </ButtonUni>
        </div>
      </header>

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <SearchBar
            placeholder="Cari Mapel..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-10 w-full md:max-w-none md:flex-1"
          />
          <div className="flex gap-2">
            <select aria-label="Filter tipe ujian" value={tipeFilter} onChange={(e) => setTipeFilter(e.target.value)} className={`${filterSelectClass} flex-1 md:w-40 md:flex-none`}>
              <option value="Semua">Semua Tipe</option>
              <option value="STS">STS</option>
              <option value="SAS">SAS</option>
              <option value="UH">UH</option>
            </select>
            <select aria-label="Filter status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${filterSelectClass} flex-1 md:w-40 md:flex-none`}>
              <option value="Semua">Semua Status</option>
              <option value="draft">Draft</option>
              <option value="aktif">Berlangsung</option>
              <option value="selesai">Selesai / Koreksi</option>
            </select>
          </div>
        </div>

        <FilterChips
          label="Kelas"
          value={kelasFilter}
          onChange={setKelasFilter}
          options={[{ value: 'Semua', label: 'Semua' }, ...[...classes].sort(compareKelas).map((c) => ({ value: c.name, label: c.name }))]}
        />
      </div>

      {notice && <p role="status" className="rounded-lg bg-th-green/25 px-3 py-2 text-sm text-ink">{notice}</p>}

      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-medium">Ujian Berlangsung</h2>
        <ul className="flex flex-col gap-2">
          {activeExams.length > 0 ? (
            activeExams.map((exam) => (
              <li key={exam.id}>
                <ExamCard
                  examData={exam}
                  cardStyle="list"
                  examLabelOverride={exam.examLabel}
                  actionLabel="Lihat Progress"
                  onAction={openExamEditor}
                  extraAction={canActivate ? (
                    <button
                      type="button"
                      onClick={() => setActivationTarget(exam)}
                      className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-line bg-primary px-3 text-sm text-th-grey hover:bg-page"
                    >
                      <i className="fi fi-rr-calendar-clock" aria-hidden="true" />
                      Aktivasi
                    </button>
                  ) : null}
                />
              </li>
            ))
          ) : (
            <p className="text-sm text-th-grey">Belum ada ujian yang sedang berlangsung.</p>
          )}
        </ul>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-medium">Ujian Lain</h2>
        <ul className="flex flex-col gap-2">
          {otherExams.length > 0 ? (
            otherExams.map((exam) => (
              <li key={exam.id}>
                <ExamCard
                  examData={exam}
                  cardStyle="list"
                  examLabelOverride={exam.examLabel}
                  actionLabel={exam.actionLabel}
                  actionClassName={exam.status === 'draft' ? 'cursor-pointer bg-primary text-th-grey' : ''}
                  onAction={openExamEditor}
                  extraAction={canActivate ? (
                    <button
                      type="button"
                      onClick={() => setActivationTarget(exam)}
                      className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-line bg-primary px-3 text-sm text-th-grey hover:bg-page"
                    >
                      <i className="fi fi-rr-calendar-clock" aria-hidden="true" />
                      Aktivasi
                    </button>
                  ) : null}
                />
              </li>
            ))
          ) : (
            <p className="text-sm text-th-grey">Belum ada ujian draft atau selesai. Klik "Buat Soal Ujian".</p>
          )}
        </ul>
      </section>

      {rawOtherExams.length > 4 && !showAllExams && (
        <ButtonUni
          type="button"
          onClick={() => setShowAllExams(true)}
          className="mx-auto -mt-2 border border-line bg-transparent px-8 py-4 font-bold text-th-grey"
        >
          Lihat Semua
        </ButtonUni>
      )}

      {activationTarget && (
        <ExamActivationDialog
          exam={activationTarget}
          onClose={() => setActivationTarget(null)}
          onSaved={async (message) => {
            setActivationTarget(null)
            setNotice(message)
            setTimeout(() => setNotice(''), 5000)
            await loadData()
          }}
        />
      )}

      <ExamRegistrationPopup
        mode={popupMode}
        isSuperAdmin={isSuperAdmin}
        subjects={subjects}
        classes={classes}
        teachers={teachers}
        onClose={() => setPopupMode(null)}
        onConfirm={createExam}
      />
    </>
  )
}

export default DaftarUjian
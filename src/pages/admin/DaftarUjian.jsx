import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import * as XLSX from 'xlsx'
import { ButtonUni } from '../../components/atom/Button'
import { SearchBar } from '../../components/atom/SearchBar'
import { CardUni } from '../../components/atom/Card'
import { useTransitionNavigate } from '../../context/TransitionContext'
import { apiRequest } from '../../api/client'
import { useCBTStore } from '../../data/store/useCBTStore'
import { isManagerRole } from '../../data/roles'
import { exportNilaiUjian } from '../../utils/exportNilai'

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

// Duplikat ujian: salin soal ke ujian draft baru, bisa langsung untuk kelas/tipe lain
function DuplicateExamDialog({ exam, classes, onClose, onDone }) {
  const firstKelas = String(exam.kelas || '').split(',')[0].trim()
  const [classId, setClassId] = useState(() => String(classes.find((c) => c.name === firstKelas)?.id || ''))
  const [tipe, setTipe] = useState(exam.tipe || 'STS')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSave = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const res = await apiRequest('/exams/manage.php', {
        method: 'POST',
        body: { action: 'duplicate', id: exam.id, tipe, ...(classId ? { class_ids: [Number(classId)] } : {}) },
      })
      const kelas = classes.find((c) => String(c.id) === classId)?.name
      onDone(res.data.id, `Ujian diduplikat (${res.data.jumlah_soal} soal) menjadi draft baru: ${[exam.mapel || exam.judul, tipe, kelas && `Kelas ${kelas}`].filter(Boolean).join(' · ')}.`)
    } catch (err) {
      setError(err.message || 'Gagal menduplikat ujian.')
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-sm"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}
    >
      <CardUni role="dialog" aria-modal="true" aria-labelledby="duplicate-title" className="h-max w-full max-w-md p-0 shadow-xl">
        <form onSubmit={handleSave}>
          <header className="border-b border-line px-6 py-4">
            <h2 id="duplicate-title" className="text-lg font-medium">Duplikat Ujian</h2>
            <p className="text-sm text-th-grey">
              {exam.mapel || exam.judul}{exam.kelas ? ` · Kelas ${exam.kelas}` : ''} · {exam.tipe} · {Number(exam.jumlah_soal) || 0} soal
            </p>
          </header>
          <div className="flex flex-col gap-4 p-6">
            <p className="text-sm text-th-grey">
              Semua soal disalin ke ujian <b className="text-ink">draft</b> baru. Jawaban dan nilai santri tidak ikut disalin.
            </p>
            <label className="flex flex-col gap-2 text-sm text-th-grey">
              Untuk kelas
              <select value={classId} onChange={(e) => setClassId(e.target.value)} className={inputClassName}>
                {!classId && <option value="">Sama seperti asal</option>}
                {classes.map((c) => <option key={c.id} value={c.id}>Kelas {c.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-2 text-sm text-th-grey">
              Tipe ujian
              <select value={tipe} onChange={(e) => setTipe(e.target.value)} className={inputClassName}>
                <option value="STS">STS</option>
                <option value="SAS">SAS</option>
                <option value="UH">UH</option>
              </select>
            </label>
            {error && <p role="alert" className="text-sm text-th-rose-darker">{error}</p>}
          </div>
          <footer className="flex gap-2 border-t border-line px-6 py-4">
            <ButtonUni type="button" onClick={onClose} disabled={saving} className="flex-1 border border-line bg-transparent text-th-grey">Batal</ButtonUni>
            <ButtonUni type="submit" disabled={saving} className="flex-[2] bg-th-blue text-th-blue-darker">{saving ? 'Menyalin...' : 'Duplikat'}</ButtonUni>
          </footer>
        </form>
      </CardUni>
    </div>
  )
}

// Reset ujian: hapus sesi, jawaban, nilai & pelanggaran (semua santri atau santri tertentu),
// mis. setelah uji coba memakai akun santri. Setelah reset, ujian bisa dikerjakan ulang.
function ResetExamDialog({ exam, canActivate, onClose, onDone }) {
  const [peserta, setPeserta] = useState(null)
  const [mode, setMode] = useState('semua') // 'semua' | 'pilih'
  const [picked, setPicked] = useState([])
  const [confirmText, setConfirmText] = useState('')
  const [openJadwal, setOpenJadwal] = useState(canActivate)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    apiRequest(`/exams/monitor.php?exam_id=${exam.id}`)
      .then((res) => setPeserta((res.data?.santri || []).filter((r) => r.session_status || r.pelanggaran > 0)))
      .catch((err) => { setPeserta([]); setError(err.message || 'Gagal memuat peserta.') })
  }, [exam.id])

  const togglePick = (id) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
  const ready = confirmText.trim().toUpperCase() === 'RESET' && (mode === 'semua' || picked.length > 0)

  const handleSave = async (event) => {
    event.preventDefault()
    if (!ready) return
    setSaving(true)
    setError('')
    try {
      const res = await apiRequest('/exams/manage.php', {
        method: 'POST',
        body: { action: 'reset', id: exam.id, ...(mode === 'pilih' ? { student_ids: picked } : {}) },
      })
      const n = res.data?.sesi_dihapus ?? 0
      const akt = res.data?.santri_diaktifkan ?? 0
      onDone(
        `Ujian ${exam.mapel || exam.judul} direset: ${n} pengerjaan santri dihapus${akt > 0 ? `, ${akt} akun santri diaktifkan kembali` : ''}.`,
        openJadwal,
      )
    } catch (err) {
      setError(err.message || 'Gagal mereset ujian.')
      setSaving(false)
    }
  }

  const statusLabel = { mengerjakan: 'Mengerjakan', selesai: 'Selesai', tersuspend: 'Tersuspend', belum_mulai: 'Ada pelanggaran' }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-sm"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}
    >
      <CardUni role="dialog" aria-modal="true" aria-labelledby="reset-title" className="h-max max-h-[90vh] w-full max-w-lg overflow-y-auto p-0 shadow-xl">
        <form onSubmit={handleSave}>
          <header className="border-b border-line px-6 py-4">
            <h2 id="reset-title" className="text-lg font-medium">Reset Ujian</h2>
            <p className="text-sm text-th-grey">
              {exam.mapel || exam.judul}{exam.kelas ? ` · Kelas ${exam.kelas}` : ''} · {exam.tipe}
            </p>
          </header>
          <div className="flex flex-col gap-4 p-6">
            {peserta && peserta.length === 0 ? (
              <p className="rounded-lg bg-page px-3 py-2 text-sm text-ink">
                Belum ada santri yang mengerjakan ujian ini, jadi tidak ada jawaban atau nilai yang dihapus.
                Lanjutkan reset untuk membuka pengaturan <b>jadwal</b> dan mengaktifkan ujian ini kembali. Soal tidak ikut terhapus.
              </p>
            ) : (
              <p className="rounded-lg bg-th-rose/20 px-3 py-2 text-sm text-ink">
                Jawaban, nilai, dan catatan pelanggaran santri yang dipilih <b>dihapus permanen</b>. Mereka bisa mengerjakan ujian ini lagi dari awal.
                Soal tidak ikut terhapus.
              </p>
            )}
            <fieldset className="flex flex-col gap-2 text-sm">
              <legend className="mb-2 text-th-grey">Yang direset</legend>
              <label className="flex cursor-pointer items-center gap-2">
                <input type="radio" name="reset-mode" checked={mode === 'semua'} onChange={() => setMode('semua')} />
                Semua santri {peserta && `(${peserta.length} peserta)`}
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input type="radio" name="reset-mode" checked={mode === 'pilih'} onChange={() => setMode('pilih')} />
                Pilih santri tertentu (mis. akun yang dipakai uji coba)
              </label>
            </fieldset>
            {mode === 'pilih' && (
              peserta === null ? (
                <p className="text-sm text-th-grey">Memuat peserta...</p>
              ) : peserta.length === 0 ? (
                <p className="text-sm text-th-grey">Belum ada santri yang mengerjakan ujian ini.</p>
              ) : (
                <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto rounded-xl border border-line p-2" aria-label="Pilih santri">
                  {peserta.map((r) => (
                    <li key={r.student_id}>
                      <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-page">
                        <input type="checkbox" checked={picked.includes(r.student_id)} onChange={() => togglePick(r.student_id)} />
                        <span className="flex-1">{r.nama}<span className="ml-2 text-xs text-th-grey">{r.kelas && `Kelas ${r.kelas}`}</span></span>
                        <span className="text-xs text-th-grey">{statusLabel[r.status] || ''}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )
            )}
            {canActivate && (
              <label className="flex cursor-pointer items-start gap-2 text-sm text-th-grey">
                <input type="checkbox" checked={openJadwal} onChange={(e) => setOpenJadwal(e.target.checked)} className="mt-0.5" />
                <span>Setelah reset, buka pengaturan jadwal untuk mengaktifkan ujian kembali</span>
              </label>
            )}
            <label className="flex flex-col gap-2 text-sm text-th-grey">
              <span>Ketik <b className="text-ink">RESET</b> untuk konfirmasi</span>
              <input aria-label="Ketik RESET untuk konfirmasi" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" className={inputClassName} />
            </label>
            {error && <p role="alert" className="text-sm text-th-rose-darker">{error}</p>}
          </div>
          <footer className="flex gap-2 border-t border-line px-6 py-4">
            <ButtonUni type="button" onClick={onClose} disabled={saving} className="flex-1 border border-line bg-transparent text-th-grey">Batal</ButtonUni>
            <ButtonUni type="submit" disabled={saving || !ready} className="flex-[2] bg-th-rose text-th-rose-darker disabled:opacity-50">
              {saving ? 'Mereset...' : mode === 'pilih' ? `Reset ${picked.length} santri` : 'Reset semua'}
            </ButtonUni>
          </footer>
        </form>
      </CardUni>
    </div>
  )
}

// Ganti guru pengampu (pemilik) ujian. Bisa sekaligus untuk semua ujian mapel yang sama
// (berguna untuk ujian hasil impor admin yang belum punya guru).
function AssignTeacherDialog({ exam, exams, teachers, onClose, onDone }) {
  const [teacherId, setTeacherId] = useState(() => String(exam.pengampu_teacher_id || teachers[0]?.id || ''))
  const sameSubject = exams.filter((e) => Number(e.subject_id) === Number(exam.subject_id))
  const [applyAll, setApplyAll] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSave = async (event) => {
    event.preventDefault()
    if (!teacherId) return
    setSaving(true)
    setError('')
    const targets = applyAll ? sameSubject : [exam]
    let ok = 0
    for (const t of targets) {
      try {
        await apiRequest('/exams/manage.php', { method: 'PUT', body: { id: t.id, teacher_id: Number(teacherId) } })
        ok++
      } catch (err) {
        setError(err.message || 'Gagal mengganti guru pengampu.')
      }
    }
    const nama = teachers.find((t) => String(t.id) === teacherId)?.nama_lengkap || 'guru'
    if (ok > 0) {
      onDone(`${ok} ujian${exam.mapel ? ` ${exam.mapel}` : ''} sekarang dipegang ${nama}.`)
    } else {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-sm"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}
    >
      <CardUni role="dialog" aria-modal="true" aria-labelledby="assign-title" className="h-max w-full max-w-md p-0 shadow-xl">
        <form onSubmit={handleSave}>
          <header className="border-b border-line px-6 py-4">
            <h2 id="assign-title" className="text-lg font-medium">Guru Pengampu</h2>
            <p className="text-sm text-th-grey">
              {exam.mapel || exam.judul}{exam.kelas ? ` · Kelas ${exam.kelas}` : ''} · {exam.tipe}
            </p>
          </header>
          <div className="flex flex-col gap-4 p-6">
            <p className="text-sm text-th-grey">
              Guru pengampu dapat mengelola soal, memantau, mengoreksi, dan melihat nilai ujian ini.
              Guru yang mengampu mapel <b className="text-ink">{exam.mapel || '-'}</b> (diatur di Data User) juga otomatis mendapat akses.
            </p>
            {teachers.length === 0 ? (
              <p className="text-sm text-th-rose-darker">Belum ada akun guru. Buat dulu di menu Data User.</p>
            ) : (
              <label className="flex flex-col gap-2 text-sm text-th-grey">
                Guru
                <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className={inputClassName}>
                  {teachers.map((t) => <option key={t.id} value={t.id}>{t.nama_lengkap}</option>)}
                </select>
              </label>
            )}
            {sameSubject.length > 1 && (
              <label className="flex cursor-pointer items-start gap-2 text-sm text-th-grey">
                <input type="checkbox" checked={applyAll} onChange={(e) => setApplyAll(e.target.checked)} className="mt-0.5" />
                <span>Terapkan ke semua ujian mapel {exam.mapel} ({sameSubject.length} ujian)</span>
              </label>
            )}
            {error && <p role="alert" className="text-sm text-th-rose-darker">{error}</p>}
          </div>
          <footer className="flex gap-2 border-t border-line px-6 py-4">
            <ButtonUni type="button" onClick={onClose} disabled={saving} className="flex-1 border border-line bg-transparent text-th-grey">Batal</ButtonUni>
            <ButtonUni type="submit" disabled={saving || !teacherId} className="flex-[2] bg-th-blue text-th-blue-darker">{saving ? 'Menyimpan...' : 'Simpan'}</ButtonUni>
          </footer>
        </form>
      </CardUni>
    </div>
  )
}

// ---------- Alur ujian: Soal -> Aktivasi -> Berlangsung -> Koreksi -> Nilai ----------
const isEnded = (ex) => ex.status === 'selesai' || (ex.status === 'aktif' && Number(ex.detik_menuju_selesai) < 0)

const stageOf = (ex) =>
  ex.status === 'draft'
    ? 'draft'
    : !isEnded(ex)
      ? 'berlangsung'
      : Number(ex.perlu_koreksi) > 0
        ? 'koreksi'
        : 'selesai'

const STEP_LABELS = ['Soal', 'Aktivasi', 'Berlangsung', 'Koreksi', 'Nilai']

function stepStates(ex) {
  const adaSoal = Number(ex.jumlah_soal) > 0
  const stage = stageOf(ex)
  const idx = stage === 'draft'
    ? (adaSoal ? 1 : 0)
    : stage === 'berlangsung' ? 2 : stage === 'koreksi' ? 3 : 5
  return STEP_LABELS.map((label, i) => ({ label, state: i < idx ? 'done' : i === idx ? 'current' : 'todo' }))
}

function ExamStepper({ exam }) {
  const steps = stepStates(exam)
  return (
    <ol className="flex flex-wrap items-center gap-1 text-xs" aria-label="Tahapan ujian">
      {steps.map((s, i) => (
        <li key={s.label} className="flex items-center gap-1">
          <span
            className={`flex items-center gap-1 rounded-full border px-2 py-0.5 ${
              s.state === 'done'
                ? 'border-th-green-dark bg-th-green/30 text-ink'
                : s.state === 'current'
                  ? 'border-th-blue-dark bg-th-blue/40 font-semibold text-ink'
                  : 'border-line text-th-offgrey'
            }`}
            aria-current={s.state === 'current' ? 'step' : undefined}
          >
            <i
              className={`fi ${s.state === 'done' ? 'fi-rr-check' : s.state === 'current' ? 'fi-rr-arrow-right' : 'fi-rr-circle'} text-[9px]`}
              aria-hidden="true"
            />
            {s.label}
            <span className="sr-only">{s.state === 'done' ? ' (selesai)' : s.state === 'current' ? ' (tahap sekarang)' : ''}</span>
          </span>
          {i < steps.length - 1 && <span className="h-px w-2 bg-line" aria-hidden="true" />}
        </li>
      ))}
    </ol>
  )
}

function AdminExamRow({ exam, canActivate, onOpen, onActivate, onMonitor, onDelete, onKoreksi, onDuplicate, onExport, onAssignTeacher, onReset }) {
  const stage = stageOf(exam)
  const adaSoal = Number(exam.jumlah_soal) > 0
  const terjadwal = stage === 'berlangsung' && Number(exam.detik_menuju_mulai) > 0
  const jam = exam.jam_mulai && exam.jam_selesai ? `${String(exam.jam_mulai).slice(0, 5)}–${String(exam.jam_selesai).slice(0, 5)}` : ''
  const tanggal = exam.tanggal ? new Date(`${String(exam.tanggal).slice(0, 10)}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

  // Satu tombol utama = langkah berikutnya yang harus dilakukan
  let primary
  let note = ''
  if (stage === 'draft' && !adaSoal) {
    primary = { label: 'Isi Soal', icon: 'fi-rr-pen-clip', run: () => onOpen(exam, 'pertanyaan') }
  } else if (stage === 'draft' && canActivate) {
    primary = { label: 'Aktivasi', icon: 'fi-rr-calendar-clock', run: () => onActivate(exam) }
  } else if (stage === 'draft') {
    primary = { label: 'Kelola Soal', icon: 'fi-rr-pen-clip', run: () => onOpen(exam, 'pertanyaan') }
    note = 'Menunggu aktivasi Super Admin'
  } else if (stage === 'berlangsung') {
    primary = { label: 'Pantau', icon: 'fi-rr-screen', run: () => onMonitor(exam) }
    if (terjadwal) note = 'Belum dimulai'
  } else if (stage === 'koreksi') {
    primary = { label: `Koreksi ${exam.perlu_koreksi} Jawaban`, icon: 'fi-rr-pen-clip', run: () => onKoreksi(exam) }
  } else {
    primary = { label: 'Lihat Hasil', icon: 'fi-rr-chart-histogram', run: () => onOpen(exam, 'jawaban') }
  }

  const secondaryClass = 'flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line bg-primary px-3 text-sm text-th-grey hover:bg-page'
  const iconClass = 'flex size-10 cursor-pointer items-center justify-center rounded-xl border border-line bg-primary text-th-grey hover:bg-page hover:text-ink'
  // Draft: tombol utama sudah "Isi/Kelola Soal" (kecuali saat tombol utamanya Aktivasi)
  const showSoal = stage !== 'draft' || (adaSoal && canActivate)
  const showJadwal = stage !== 'draft'
  const showUnduh = stage === 'koreksi' || stage === 'selesai'

  return (
    <CardUni className="flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="text-lg/[120%] font-medium">{exam.mapel || exam.judul}</h3>
          <span className="text-sm text-th-grey">
            {[exam.tipe, exam.kelas && `Kelas ${exam.kelas}`, tanggal, jam].filter(Boolean).join(' · ')}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <ExamStepper exam={exam} />
          <span className="text-xs text-th-grey">
            {Number(exam.jumlah_soal) || 0} soal{Number(exam.jumlah_peserta) > 0 ? ` · ${exam.jumlah_peserta} peserta` : ''}
          </span>
          {onAssignTeacher ? (
            <button
              type="button"
              onClick={() => onAssignTeacher(exam)}
              title="Ganti guru pengampu"
              className="flex cursor-pointer items-center gap-1 text-xs text-th-grey underline-offset-2 hover:text-ink hover:underline"
            >
              <i className="fi fi-rr-chalkboard-user text-[10px]" aria-hidden="true" />
              {exam.pengampu_teacher_id ? exam.nama_pengampu : 'Belum ada guru pengampu'}
            </button>
          ) : exam.pengampu_teacher_id ? (
            <span className="flex items-center gap-1 text-xs text-th-grey">
              <i className="fi fi-rr-chalkboard-user text-[10px]" aria-hidden="true" /> {exam.nama_pengampu}
            </span>
          ) : null}
          {note && <span className="text-xs font-medium text-th-grey">{note}</span>}
          {stage === 'berlangsung' && Number(exam.perlu_koreksi) > 0 && (
            <button type="button" onClick={() => onKoreksi(exam)} className="flex cursor-pointer items-center gap-1 text-xs font-medium text-th-blue-darker underline underline-offset-2">
              <i className="fi fi-rr-pen-clip text-[10px]" aria-hidden="true" /> Koreksi {exam.perlu_koreksi} jawaban
            </button>
          )}
        </div>
      </div>
      {/* Slot tombol tetap: posisi & lebar sama di setiap baris (slot kosong tetap memakan tempat) */}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {showSoal ? (
          <button type="button" onClick={() => onOpen(exam, 'pertanyaan')} className={`${secondaryClass} w-24`} title="Lihat / ubah soal">
            <i className="fi fi-rr-document" aria-hidden="true" /> Soal
          </button>
        ) : <span aria-hidden="true" className="hidden w-24 md:block" />}
        {canActivate && (showJadwal ? (
          <button type="button" onClick={() => onActivate(exam)} className={`${secondaryClass} w-28`}>
            <i className="fi fi-rr-calendar-clock" aria-hidden="true" /> Jadwal
          </button>
        ) : <span aria-hidden="true" className="hidden w-28 md:block" />)}
        {showUnduh ? (
          <button
            type="button"
            onClick={() => onExport(exam)}
            aria-label={`Unduh nilai ${exam.mapel || exam.judul} ke Excel`}
            title="Unduh nilai (Excel)"
            className={iconClass}
          >
            <i className="fi fi-rr-file-export" aria-hidden="true" />
          </button>
        ) : <span aria-hidden="true" className="hidden size-10 md:block" />}
        <button
          type="button"
          onClick={() => onDuplicate(exam)}
          aria-label={`Duplikat ujian ${exam.mapel || exam.judul}`}
          title="Duplikat ujian (salin soal)"
          className={iconClass}
        >
          <i className="fi fi-rr-copy-alt" aria-hidden="true" />
        </button>
        {onReset && (stage !== 'draft' ? (
          <button
            type="button"
            onClick={() => onReset(exam)}
            aria-label={`Reset ujian ${exam.mapel || exam.judul}`}
            title="Reset ujian (hapus jawaban & nilai santri)"
            className={iconClass}
          >
            <i className="fi fi-rr-rotate-left" aria-hidden="true" />
          </button>
        ) : <span aria-hidden="true" className="hidden size-10 md:block" />)}
        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(exam)}
            aria-label={`Hapus ujian ${exam.mapel || exam.judul}`}
            title="Hapus ujian"
            className="flex size-10 cursor-pointer items-center justify-center rounded-xl border border-line bg-primary text-th-grey hover:border-th-rose-dark hover:bg-th-rose/25 hover:text-th-rose-darker"
          >
            <i className="fi fi-rr-trash" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={primary.run}
          className="flex h-10 w-52 cursor-pointer items-center justify-center gap-2 rounded-xl border border-th-blue-dark bg-th-blue px-4 text-sm font-semibold text-th-blue-darker hover:brightness-95"
        >
          <i className={`fi ${primary.icon}`} aria-hidden="true" />
          {primary.label}
        </button>
      </div>
    </CardUni>
  )
}

function DaftarUjian() {
  const [searchParams, setSearchParams] = useSearchParams()
  // Tautan dari dashboard: ?status=draft|berlangsung|koreksi|selesai, ?buat=1, ?impor=1
  const [popupMode, setPopupMode] = useState(() =>
    searchParams.get('buat') ? 'create' : searchParams.get('impor') ? 'import' : null)
  const [statusFilter, setStatusFilter] = useState(() => {
    const st = searchParams.get('status')
    return ['draft', 'berlangsung', 'koreksi', 'selesai'].includes(st) ? st : 'Semua'
  })
  const [activationTarget, setActivationTarget] = useState(null)
  const [notice, setNotice] = useState('')
  const [undoExam, setUndoExam] = useState(null) // ujian yang baru dihapus (bisa diurungkan)
  const [duplicateTarget, setDuplicateTarget] = useState(null)
  const [assignTarget, setAssignTarget] = useState(null)
  const [resetTarget, setResetTarget] = useState(null)
  const [deletedExams, setDeletedExams] = useState(null) // null = belum dibuka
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
    let resExams
    let resMaster
    try {
      ;[resExams, resMaster] = await Promise.all([
        apiRequest('/exams/manage.php'),
        apiRequest('/academic/master.php'),
      ])
    } catch (err) {
      // Jangan diam-diam tampil kosong: beri tahu bahwa data gagal dimuat
      setNotice(`Gagal memuat daftar ujian: ${err?.message || 'kesalahan server'}. Coba muat ulang halaman.`)
      return
    }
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
    if (searchParams.get('buat') || searchParams.get('impor')) {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        next.delete('buat')
        next.delete('impor')
        return next
      }, { replace: true })
    }
    // Hanya sekali saat halaman dibuka (membersihkan parameter tautan)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filteredExams = exams.filter((e) => {
    const cocokNama =
      (e.mapel || '').toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
      (e.judul || '').toLowerCase().includes(searchQuery.trim().toLowerCase())
    const cocokTipe = tipeFilter === 'Semua' || e.tipe === tipeFilter
    const cocokKelas =
      kelasFilter === 'Semua' ||
      (e.kelas || '').split(',').map((k) => k.trim()).includes(kelasFilter)

    // "Perlu koreksi" = ada jawaban esai/isian yang belum dikoreksi, termasuk ujian yang masih berjalan
    const cocokStatus = statusFilter === 'Semua'
      || (statusFilter === 'koreksi' ? Number(e.perlu_koreksi) > 0 : stageOf(e) === statusFilter)

    return cocokNama && cocokTipe && cocokKelas && cocokStatus
  })

  const groups = [
    { key: 'berlangsung', title: 'Sedang Berlangsung / Terjadwal', empty: 'Tidak ada ujian yang sedang berlangsung.' },
    { key: 'koreksi', title: 'Perlu Dikoreksi' },
    { key: 'draft', title: 'Draft (Belum Aktif)' },
    { key: 'selesai', title: 'Selesai' },
  ].map((g) => ({ ...g, items: filteredExams.filter((e) => stageOf(e) === g.key) }))

  const openExamEditor = (exam, tab = 'pertanyaan') => {
    transitionNavigate(`/admin/daftar-ujian/${exam.id}?tab=${tab}`)
  }
  const deleteExam = async (exam) => {
    const nama = [exam.mapel || exam.judul, exam.tipe, exam.kelas && `Kelas ${exam.kelas}`].filter(Boolean).join(' · ')
    const peserta = Number(exam.jumlah_peserta) || 0
    const pesan = peserta > 0
      ? `Hapus ujian "${nama}"?

Ujian ini sudah dikerjakan ${peserta} santri. Jawaban dan nilainya tidak akan tampil lagi.`
      : `Hapus ujian "${nama}"?`
    if (!window.confirm(pesan)) return
    try {
      await apiRequest(`/exams/manage.php?id=${exam.id}`, { method: 'DELETE' })
      setExams((prev) => prev.filter((e) => e.id !== exam.id))
      setNotice(`Ujian "${nama}" dihapus.`)
      setUndoExam(exam)
      if (deletedExams) loadDeleted()
    } catch (err) {
      setUndoExam(null)
      setNotice(err?.message || 'Gagal menghapus ujian.')
    }
  }

  const loadDeleted = () => apiRequest('/exams/manage.php?deleted=1')
    .then((res) => setDeletedExams(res.data || []))
    .catch(() => setDeletedExams([]))

  const restoreExam = async (exam) => {
    try {
      await apiRequest('/exams/manage.php', { method: 'POST', body: { action: 'restore', id: exam.id } })
      setUndoExam(null)
      setNotice(`Ujian "${[exam.mapel || exam.judul, exam.tipe].filter(Boolean).join(' · ')}" dipulihkan.`)
      setTimeout(() => setNotice(''), 5000)
      await loadData()
      if (deletedExams) loadDeleted()
    } catch (err) {
      setNotice(err?.message || 'Gagal memulihkan ujian.')
    }
  }

  const [exportingId, setExportingId] = useState(null)
  const exportExam = async (exam) => {
    if (exportingId) return
    setExportingId(exam.id)
    try {
      await exportNilaiUjian(exam)
    } catch (err) {
      setNotice(err?.message || 'Gagal mengunduh nilai.')
    } finally {
      setExportingId(null)
    }
  }

  const openKoreksi = (exam) => transitionNavigate(`/admin/daftar-ujian/${exam.id}/koreksi`)

  const openMonitor = (exam) => transitionNavigate(`/admin/pantau-ujian?exam=${exam.id}`)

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
              <option value="berlangsung">Berlangsung</option>
              <option value="koreksi">Perlu Koreksi</option>
              <option value="selesai">Selesai</option>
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

      {notice && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-th-green/25 px-3 py-2 text-sm text-ink">
          <span>{notice}</span>
          <span className="flex items-center gap-3">
            {undoExam && (
              <button type="button" onClick={() => restoreExam(undoExam)} className="flex cursor-pointer items-center gap-1.5 font-semibold underline underline-offset-2">
                <i className="fi fi-rr-undo text-xs" aria-hidden="true" /> Urungkan
              </button>
            )}
            <button type="button" aria-label="Tutup pemberitahuan" onClick={() => { setNotice(''); setUndoExam(null) }} className="cursor-pointer text-th-grey hover:text-ink">
              <i className="fi fi-rr-cross-small" aria-hidden="true" />
            </button>
          </span>
        </div>
      )}

      {groups.map((g) => {
        // Tanpa filter status: kelompok kosong disembunyikan (kecuali "berlangsung"), Selesai dipotong 4
        if (g.items.length === 0 && (g.key !== 'berlangsung' || statusFilter !== 'Semua')) return null
        const limited = g.key === 'selesai' && !showAllExams && statusFilter === 'Semua'
        const items = limited ? g.items.slice(0, 4) : g.items
        return (
          <section key={g.key} className="flex flex-col gap-4">
            <h2 className="text-2xl font-medium">
              {g.title} <span className="text-base font-normal text-th-grey">({g.items.length})</span>
            </h2>
            {items.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {items.map((exam) => (
                  <li key={exam.id}>
                    <AdminExamRow
                      exam={exam}
                      canActivate={canActivate}
                      onOpen={openExamEditor}
                      onActivate={setActivationTarget}
                      onMonitor={openMonitor}
                      onDelete={isSuperAdmin ? deleteExam : undefined}
                      onKoreksi={openKoreksi}
                      onDuplicate={setDuplicateTarget}
                      onExport={exportExam}
                      onAssignTeacher={isSuperAdmin ? setAssignTarget : undefined}
                      onReset={isSuperAdmin ? setResetTarget : undefined}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-th-grey">{g.empty}</p>
            )}
            {limited && g.items.length > 4 && (
              <ButtonUni
                type="button"
                onClick={() => setShowAllExams(true)}
                className="mx-auto border border-line bg-transparent px-8 py-4 font-bold text-th-grey"
              >
                Lihat Semua ({g.items.length})
              </ButtonUni>
            )}
          </section>
        )
      })}

      {filteredExams.length === 0 && (
        <p className="text-sm text-th-grey">Tidak ada ujian yang cocok dengan filter. Klik "Buat Soal Ujian" untuk membuat ujian baru.</p>
      )}

      {isSuperAdmin && (
        <section aria-labelledby="judul-terhapus" className="flex flex-col gap-3 border-t border-line pt-6">
          <button
            type="button"
            aria-expanded={deletedExams !== null}
            onClick={() => (deletedExams === null ? loadDeleted() : setDeletedExams(null))}
            className="flex w-fit cursor-pointer items-center gap-2 text-sm text-th-grey hover:text-ink"
          >
            <i className="fi fi-rr-trash-restore" aria-hidden="true" />
            <span id="judul-terhapus">Ujian Terhapus</span>
            <i className={`fi ${deletedExams === null ? 'fi-rr-angle-small-down' : 'fi-rr-angle-small-up'} text-xs`} aria-hidden="true" />
          </button>
          {deletedExams !== null && (
            deletedExams.length === 0 ? (
              <p className="text-sm text-th-grey">Tidak ada ujian yang terhapus.</p>
            ) : (
              <ul className="flex flex-col overflow-hidden rounded-2xl border border-line bg-primary">
                {deletedExams.map((ex) => (
                  <li key={ex.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0">
                    <span className="flex flex-col">
                      <span className="font-medium">{[ex.mapel || ex.judul, ex.tipe, ex.kelas && `Kelas ${ex.kelas}`].filter(Boolean).join(' · ')}</span>
                      <span className="text-xs text-th-grey">
                        {ex.jumlah_soal} soal{ex.jumlah_peserta > 0 ? ` · ${ex.jumlah_peserta} peserta` : ''} · dihapus {new Date(String(ex.deleted_at).replace(' ', 'T')).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </span>
                    <button type="button" onClick={() => restoreExam(ex)} className="flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 text-sm text-th-grey hover:bg-page">
                      <i className="fi fi-rr-undo" aria-hidden="true" /> Pulihkan
                    </button>
                  </li>
                ))}
              </ul>
            )
          )}
        </section>
      )}

      {assignTarget && (
        <AssignTeacherDialog
          exam={assignTarget}
          exams={exams}
          teachers={teachers}
          onClose={() => setAssignTarget(null)}
          onDone={(message) => {
            setAssignTarget(null)
            setUndoExam(null)
            setNotice(message)
            loadData()
          }}
        />
      )}

      {resetTarget && (
        <ResetExamDialog
          exam={resetTarget}
          canActivate={canActivate}
          onClose={() => setResetTarget(null)}
          onDone={async (message, openJadwal) => {
            const target = resetTarget
            setResetTarget(null)
            setUndoExam(null)
            setNotice(message)
            await loadData()
            if (openJadwal) setActivationTarget(target)
          }}
        />
      )}

      {duplicateTarget && (
        <DuplicateExamDialog
          exam={duplicateTarget}
          classes={classes}
          onClose={() => setDuplicateTarget(null)}
          onDone={(_newId, message) => {
            setDuplicateTarget(null)
            setUndoExam(null)
            setNotice(message)
            setStatusFilter('Semua')
            loadData()
          }}
        />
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
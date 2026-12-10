import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import ImportSantriDialog from '../../components/ImportSantriDialog'
import { ButtonUni } from '../../components/atom/Button'
import { SearchBar } from '../../components/atom/SearchBar'
import { SegmentedControl, SegmentedOption } from '../../components/atom/SegmentControl'
import SiswaListItem from '../../components/SiswaListItem'
import RekapUjian from '../RekapUjian'
import BackIcon from '../../components/atom/CustomIcons'
import { useCBTStore } from '../../data/store/useCBTStore'
import { apiRequest } from '../../api/client'
import { isManagerRole } from '../../data/roles'
const DEFAULT_AVATAR = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%23e5e7eb'/%3E%3Ccircle cx='32' cy='24' r='12' fill='%239ca3af'/%3E%3Cellipse cx='32' cy='56' rx='20' ry='14' fill='%239ca3af'/%3E%3C/svg%3E"

function StudentHeading({ siswa, onBack }) {
  const nama = typeof siswa.nama === 'object' ? siswa.nama.lengkap : (siswa.nama || siswa.nama_lengkap)

  return (
    <>
      <button
        type="button"
        onClick={onBack}
        className="flex items-center gap-2 font-bold text-th-grey"
      >
        Kembali ke Daftar Siswa
        <BackIcon className="size-6" />
      </button>
      <div className="flex items-center gap-4">
        <img src={siswa.avatar || DEFAULT_AVATAR} alt="" onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = DEFAULT_AVATAR }} className="size-14 rounded-xl object-cover" />
        <div className="space-y-1">
          <h1 className="text-lg font-medium">{nama}</h1>
          <p className="text-sm text-th-grey">Kelas {siswa.kelas || '-'}</p>
        </div>
      </div>
    </>
  )
}

function DeleteStudentDialog({ siswa, onCancel, onConfirm }) {
  if (!siswa) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 px-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-student-title"
        className="w-full max-w-md overflow-hidden rounded-2xl bg-primary shadow-2xl"
      >
        <div className="space-y-2 px-6 py-5">
          <h2 id="delete-student-title" className="text-lg font-semibold">Delete User?</h2>
          <p className="text-sm text-th-grey">Apakah Anda yakin mau menghapus user ini?</p>
          <div className="flex gap-3 rounded-xl border border-th-rose p-3 text-xs text-th-grey">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-th-rose/20 text-th-rose-darker">
              <i className="fi fi-rr-triangle-warning" aria-hidden="true" />
            </span>
            <p>Bila anda setuju maka user dan data terkait tidak bisa dikembalikan.</p>
          </div>
        </div>
        <div className="flex justify-end gap-3 border-t border-line px-6 py-4">
          <ButtonUni
            type="button"
            onClick={onCancel}
            className="border border-line bg-primary text-th-grey hover:bg-page"
          >
            Tidak
          </ButtonUni>
          <ButtonUni
            type="button"
            onClick={onConfirm}
            className="bg-th-rose text-th-rose-darker hover:opacity-80"
          >
            Ya, Hapus
          </ButtonUni>
        </div>
      </section>
    </div>
  )
}

function ViolationHistory({ siswa, onBack }) {
  const [violations, setViolations] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    apiRequest(`/users/violations.php?user_id=${siswa.id}`)
      .then((res) => {
        if (active) setViolations(res.data || [])
      })
      .catch(() => {
        if (active) setViolations([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [siswa.id])

  return (
    <>
      <StudentHeading siswa={siswa} onBack={onBack} />
      <section aria-label="Riwayat pelanggaran" className="overflow-x-auto rounded-2xl bg-primary">
        <div className="grid min-w-[620px] grid-cols-[44px_minmax(250px,1fr)_minmax(220px,1fr)] items-center gap-3 rounded-t-2xl bg-th-rose/20 px-3 py-3 text-xs font-medium text-th-rose-darker">
          <span>No</span>
          <span>Jenis pelanggaran</span>
          <span>Ujian</span>
        </div>
        {loading ? (
          <p className="border-t border-line px-3 py-6 text-center text-xs text-th-grey">
            Memuat riwayat pelanggaran...
          </p>
        ) : violations.length > 0 ? (
          violations.map((item, index) => (
            <div
              key={item.id || `${item.jenis}-${index}`}
              className="grid min-w-[620px] grid-cols-[44px_minmax(250px,1fr)_minmax(220px,1fr)] items-center gap-3 border-t border-line px-3 py-3 text-xs"
            >
              <span className="text-th-rose-dark">{index + 1}</span>
              <span>
                <strong className="block font-medium">{item.jenis}</strong>
                <span className="text-th-grey">{item.tanggal}</span>
              </span>
              <span className="text-th-grey">{item.ujian}</span>
            </div>
          ))
        ) : (
          <p className="border-t border-line px-3 py-6 text-center text-xs text-th-grey">
            Siswa ini belum memiliki catatan pelanggaran.
          </p>
        )}
      </section>
    </>
  )
}

function DataSiswa({ mode = 'overview' }) {
  const userData = useCBTStore((state) => state.userData)
  // Super Admin & Admin = pengelola
  const isSuperAdmin = isManagerRole(userData?.role)
  const isNilaiPage = mode === 'nilai'
  const [roleTab, setRoleTab] = useState('santri')
  const [gradeFiltersVisible, setGradeFiltersVisible] = useState(false)
  const [selectedStudentIds, setSelectedStudentIds] = useState([])
  const [mapelFilter, setMapelFilter] = useState('')
  const [periodeFilter, setPeriodeFilter] = useState('')
  const [tahunAjaranFilter, setTahunAjaranFilter] = useState('')
  const [siswaList, setSiswaList] = useState([])
  const [guruList, setGuruList] = useState([])
  const [classes, setClasses] = useState([])
  const [subjects, setSubjects] = useState([])
  const [rawResults, setRawResults] = useState([])

  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [kelasFilter, setKelasFilter] = useState('Semua')
  // Tautan dari dashboard: ?status=suspended, ?tambah=1
  const [suspendedOnly, setSuspendedOnly] = useState(() => searchParams.get('status') === 'suspended')
  const [importOpen, setImportOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [selectedSiswa, setSelectedSiswa] = useState(null)
  const [detailPage, setDetailPage] = useState(null)

  // Form tambah hanya untuk pengelola akun
  const [modalMode, setModalMode] = useState(() =>
    mode === 'overview' && isSuperAdmin && searchParams.get('tambah') ? 'santri' : null)

  // Parameter tautan hanya dipakai sekali; hapus agar refresh/kembali tidak membuka form lagi
  useEffect(() => {
    if (searchParams.get('tambah') || searchParams.get('status')) {
      setSearchParams({}, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [form, setForm] = useState({ nis: '', nama_lengkap: '', email: '', class_id: '', password: '' })
  const [formGuru, setFormGuru] = useState({ nip: '', nama_lengkap: '', email: '', password: '', subject_ids: [] })
  const [editingGuru, setEditingGuru] = useState(null)

  const fetchData = async () => {
    const requests = [
      apiRequest('/users/manage.php?role=santri'),
      apiRequest('/academic/master.php?all_subjects=1'),
      apiRequest('/sessions/results.php'),
    ]
    if (isSuperAdmin) {
      requests.push(apiRequest('/users/manage.php?role=guru'))
    }
    const [resSiswa, resMaster, resResults, resGuru] = await Promise.all(requests)

    // Nilai = jumlah poin yang diperoleh santri dari hasil ujian, apa adanya
    const nilaiByStudent = {}
    for (const r of resResults.data || []) {
      const key = r.nis || r.nama_santri
      if (!key) continue
      if (!nilaiByStudent[key]) nilaiByStudent[key] = {}
      const skor = Math.round(Number(r.nilai) * 100) / 100
      for (const k of [r.kode, r.mapel]) {
        if (k && nilaiByStudent[key][k] === undefined) nilaiByStudent[key][k] = skor
      }
    }

    const mappedSiswa = (resSiswa.data || []).map((s) => ({
      ...s,
      nama: s.nama_lengkap,
      email: s.email || `${s.username}@student.abudzar.sch.id`,
      kelas: s.kelas || '-',
      avatar: s.avatar || DEFAULT_AVATAR,
      status:
        s.status === 'suspended'
          ? 'Suspended'
          : s.status === 'in_progress'
          ? 'Sedang Ujian'
          : s.status === 'active'
          ? 'Aktif'
          : 'Tidak aktif',
      nilai: nilaiByStudent[s.nis] || nilaiByStudent[s.nama_lengkap] || {},
    }))

    setSiswaList(mappedSiswa)
    setRawResults(resResults.data || [])
    setClasses(resMaster.data?.classes || [])
    setSubjects(resMaster.data?.subjects || [])
    if (resGuru) setGuruList(resGuru.data || [])
  }

  const mapelNilai = useMemo(
    () => subjects.map((s) => s.kode || s.name),
    [subjects]
  )
  
  useEffect(() => {
    const init = async () => {
      await fetchData()
    }
    init()
    // Muat ulang tiap 30 detik, hanya saat tab ini sedang dilihat (data santri & seluruh nilai
    // cukup besar; dimuat tiap 3 detik terlalu membebani server saat ujian berlangsung)
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') fetchData()
    }, 30000)
    return () => clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin])

  const toggleSubjectId = (list, id) => {
    const numId = Number(id)
    return list.includes(numId) ? list.filter((item) => item !== numId) : [...list, numId]
  }

  const handleTambah = async (e) => {
    e.preventDefault()
    const autoNis = form.email.split('@')[0] || String(Date.now())
    await apiRequest('/users/manage.php', {
      method: 'POST',
      body: {
        role: 'santri',
        ...form,
        nis: autoNis,
        password: form.password || autoNis,
      },
    })
    setForm({ nis: '', nama_lengkap: '', email: '', class_id: '', password: '' })
    setModalMode(null)
    fetchData()
  }

  const handleTambahGuru = async (e) => {
    e.preventDefault()
    await apiRequest('/users/manage.php', {
      method: 'POST',
      body: {
        role: 'guru',
        ...formGuru,
        username: formGuru.nip || formGuru.email,
        password: formGuru.password || 'GuruCBT2026!',
      },
    })
    setFormGuru({ nip: '', nama_lengkap: '', email: '', password: '', subject_ids: [] })
    setModalMode(null)
    fetchData()
  }

  const handleSimpanMapelGuru = async (e) => {
    e.preventDefault()
    if (!editingGuru) return
    await apiRequest('/users/manage.php', {
      method: 'PUT',
      body: {
        id: editingGuru.id,
        action: 'update_subjects',
        subject_ids: editingGuru.subject_ids || [],
      },
    })
    setEditingGuru(null)
    setModalMode(null)
    fetchData()
  }

  const handleActivateStudent = async (student) => {
    try {
      await apiRequest('/users/manage.php', {
        method: 'PUT',
        body: {
          id: student.id,
          action: 'unsuspend_student',
        },
      })
      setSiswaList((current) =>
        current.map((item) =>
          item.id === student.id ? { ...item, status: 'Aktif' } : item
        )
      )
      fetchData()
    } catch (err) {
      alert(err.message || 'Gagal mengaktifkan ujian santri.')
    }
  }

  const handleDeleteStudent = async () => {
    if (!deleteTarget) return
    await apiRequest(`/users/manage.php?id=${deleteTarget.id}`, {
      method: 'DELETE',
    }).catch(() => {})
    setSiswaList((current) => current.filter((item) => item.id !== deleteTarget.id))
    setDeleteTarget(null)
  }

  const filteredSiswa = useMemo(() => siswaList.filter((item) => {
    const nama = typeof item.nama === 'object' ? item.nama.lengkap : (item.nama || '')
    const query = search.trim().toLowerCase()
    const cocokNama = nama.toLowerCase().includes(query)
    const cocokEmail = (item.email || '').toLowerCase().includes(query)
    const cocokNis = (item.nis || '').includes(query)
    const cocokKelas = kelasFilter === 'Semua' || item.kelas === kelasFilter

    return (cocokNama || cocokEmail || cocokNis)
      && cocokKelas
      && (!suspendedOnly || item.status === 'Suspended')
  }), [kelasFilter, search, siswaList, suspendedOnly])

  const displayedMapelNilai = useMemo(
    () => (mapelFilter ? mapelNilai.filter((m) => m === mapelFilter) : mapelNilai),
    [mapelNilai, mapelFilter]
  )

  const visibleStudentIds = filteredSiswa.map((item) => item.id || item.nis)
  const allVisibleStudentsSelected =
    visibleStudentIds.length > 0 &&
    visibleStudentIds.every((id) => selectedStudentIds.includes(id))

  const toggleSelectAll = () => {
    setSelectedStudentIds((current) =>
      allVisibleStudentsSelected
        ? current.filter((id) => !visibleStudentIds.includes(id))
        : [...new Set([...current, ...visibleStudentIds])]
    )
  }

  const [exporting, setExporting] = useState(false)

  // Export ke Excel: sheet "Rekap" (santri x mapel) + sheet "Detail" (semua hasil ujian)
  const exportScores = async () => {
    const selectedStudents = filteredSiswa.filter((item) =>
      selectedStudentIds.includes(item.id || item.nis)
    )
    const exportSiswa = selectedStudents.length > 0 ? selectedStudents : filteredSiswa
    setExporting(true)
    try {
      const XLSX = await import('xlsx')
      const rekap = exportSiswa.map((item) => {
        const nama = typeof item.nama === 'object' ? item.nama.lengkap : item.nama
        const row = { 'Nama Lengkap': nama, NIS: item.nis || '', Kelas: item.kelas }
        const nilaiAngka = []
        displayedMapelNilai.forEach((mapel) => {
          const v = item.nilai?.[mapel]
          row[mapel] = v ?? ''
          if (typeof v === 'number') nilaiAngka.push(v)
        })
        row['Rata-rata'] = nilaiAngka.length ? Math.round((nilaiAngka.reduce((a, b) => a + b, 0) / nilaiAngka.length) * 100) / 100 : ''
        return row
      })

      const nisSet = new Set(exportSiswa.map((s) => s.nis))
      const detail = rawResults
        .filter((r) => nisSet.has(r.nis))
        .map((r) => ({
          'Nama Lengkap': r.nama_santri,
          NIS: r.nis || '',
          Kelas: r.kelas || '',
          Ujian: r.judul,
          Mapel: r.mapel || '',
          Tipe: r.tipe || '',
          Semester: r.semester || '',
          Tanggal: r.tanggal || '',
          Nilai: Number(r.nilai),
          'Poin Maksimal': Number(r.max_poin),
          Benar: r.jumlah_benar,
          Salah: r.jumlah_salah,
          Kosong: r.jumlah_kosong,
          'Waktu Kirim': r.submitted_at || '',
        }))

      const wb = XLSX.utils.book_new()
      const wsRekap = XLSX.utils.json_to_sheet(rekap)
      wsRekap['!cols'] = [{ wch: 32 }, { wch: 16 }, { wch: 10 }, ...displayedMapelNilai.map(() => ({ wch: 12 })), { wch: 10 }]
      XLSX.utils.book_append_sheet(wb, wsRekap, 'Rekap')

      // Satu sheet per kelas (untuk wali kelas) + baris rata-rata kelas per mapel
      const rata = (list) => {
        const angka = list.filter((v) => typeof v === 'number')
        return angka.length ? Math.round((angka.reduce((a, b) => a + b, 0) / angka.length) * 100) / 100 : ''
      }
      const perKelas = new Map()
      rekap.forEach((row) => {
        const k = row.Kelas || 'Tanpa Kelas'
        if (!perKelas.has(k)) perKelas.set(k, [])
        perKelas.get(k).push(row)
      })
      if (perKelas.size > 1 || displayedMapelNilai.length > 0) {
        ;[...perKelas.keys()].sort((a, b) => String(a).localeCompare(String(b), 'id', { numeric: true })).forEach((kelas) => {
          const list = perKelas.get(kelas).slice().sort((a, b) => String(a['Nama Lengkap']).localeCompare(String(b['Nama Lengkap'])))
          const rows = list.map((r, i) => ({ No: i + 1, ...r }))
          const ringkas = { No: '', 'Nama Lengkap': 'Rata-rata kelas', NIS: '', Kelas: '' }
          displayedMapelNilai.forEach((m) => { ringkas[m] = rata(list.map((r) => r[m])) })
          ringkas['Rata-rata'] = rata(list.map((r) => r['Rata-rata']))
          rows.push({}, ringkas)
          const ws = XLSX.utils.json_to_sheet(rows)
          ws['!cols'] = [{ wch: 5 }, { wch: 32 }, { wch: 16 }, { wch: 10 }, ...displayedMapelNilai.map(() => ({ wch: 12 })), { wch: 10 }]
          const name = `Kelas ${kelas}`.replace(/[\\/?*[\]:]/g, '').slice(0, 31)
          if (!wb.SheetNames.includes(name)) XLSX.utils.book_append_sheet(wb, ws, name)
        })
      }
      const wsDetail = XLSX.utils.json_to_sheet(detail.length ? detail : [{ Keterangan: 'Belum ada hasil ujian' }])
      wsDetail['!cols'] = [{ wch: 32 }, { wch: 16 }, { wch: 10 }, { wch: 30 }, { wch: 18 }, { wch: 8 }, { wch: 10 }, { wch: 12 }, { wch: 8 }, { wch: 8 }, { wch: 10 }, { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 20 }]
      XLSX.utils.book_append_sheet(wb, wsDetail, 'Detail')
      const tanggal = new Date().toISOString().slice(0, 10)
      XLSX.writeFile(wb, `daftar-nilai-${tanggal}.xlsx`)
    } finally {
      setExporting(false)
    }
  }


  const filteredGuru = guruList.filter((g) => {
    const q = search.trim().toLowerCase()
    return (
      g.nama_lengkap?.toLowerCase().includes(q) ||
      g.nip?.toLowerCase().includes(q) ||
      g.mapel_diampu?.toLowerCase().includes(q)
    )
  })

  const showDetail = (student, page) => {
    setSelectedSiswa(student)
    setDetailPage(page)
  }

  const goBack = () => {
    setDetailPage(null)
    setSelectedSiswa(null)
  }
  if (detailPage && selectedSiswa) {
    return detailPage === 'recap'
      ? <RekapUjian student={selectedSiswa} onBack={goBack} />
      : <ViolationHistory siswa={selectedSiswa} onBack={goBack} />
  }

  return (
    <>
    <header className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="shrink-0 text-3xl font-bold font-title md:text-4xl">
            {isNilaiPage ? 'Daftar Nilai' : roleTab === 'guru' ? 'Daftar Guru' : 'Daftar Santri'}
          </h1>
          {!isNilaiPage && isSuperAdmin && (
            <SegmentedControl value={roleTab} onChange={setRoleTab} className="w-auto">
              <SegmentedOption value="santri">Santri</SegmentedOption>
              <SegmentedOption value="guru">Guru</SegmentedOption>
            </SegmentedControl>
          )}
        </div>
        {!isNilaiPage && isSuperAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            {roleTab === 'santri' ? (
              <>
                <ButtonUni
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="h-10 gap-2 border border-th-blue-dark text-sm text-th-blue-darker"
                >
                  <i className="fi fi-rr-file-import" aria-hidden="true" />
                  Impor dari Excel
                </ButtonUni>
                <ButtonUni
                  type="button"
                  onClick={() => setModalMode('santri')}
                  className="h-10 gap-2 border border-line bg-primary text-sm text-th-grey"
                >
                  <i className="fi fi-rr-user-add" aria-hidden="true" />
                  Tambah Santri
                </ButtonUni>
              </>
            ) : (
              <ButtonUni
                type="button"
                onClick={() => setModalMode('guru')}
                className="h-10 gap-2 border border-line bg-primary text-sm text-th-grey"
              >
                <i className="fi fi-rr-user-add" aria-hidden="true" />
                Tambah Guru
              </ButtonUni>
            )}
          </div>
        )}
      </div>
      {notice && <p role="status" className="rounded-lg bg-th-green/25 px-3 py-2 text-sm text-ink">{notice}</p>}

      {isNilaiPage ? (
        <>
          <div className="flex min-w-0 w-full items-center gap-2">
            <SearchBar
              placeholder="Cari Siswa..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-10 w-full flex-1"
            />
            <ButtonUni
              type="button"
              aria-expanded={gradeFiltersVisible}
              aria-controls="grade-filter-options"
              onClick={() => setGradeFiltersVisible((visible) => !visible)}
              className="h-10 w-32 shrink-0 gap-2 border border-line bg-primary px-4 text-th-grey hover:bg-page justify-start"
            >
              <i className="fi fi-rr-settings-sliders" aria-hidden="true" />
              Filters
              <i className={`fi ${gradeFiltersVisible ? 'fi-rs-angle-up' : 'fi-rs-angle-down'} text-th-offgrey text-xs/[70%] ml-auto`} aria-hidden="true" />
            </ButtonUni>
          </div>
          {gradeFiltersVisible && (
            <div id="grade-filter-options" className="grid grid-cols-2 gap-2 md:grid-cols-5">
              <select
                aria-label="Filter kelas nilai"
                value={kelasFilter}
                onChange={(event) => setKelasFilter(event.target.value)}
                className="h-11 min-w-0 rounded-lg border border-line bg-primary px-3 text-sm text-th-grey outline-none focus:border-th-grey"
              >
                <option value="Semua">Semua Kelas</option>
                {classes.map((c) => <option key={c.id} value={c.name}>Kelas {c.name}</option>)}
              </select>
              <select
                aria-label="Filter mapel"
                value={mapelFilter}
                onChange={(event) => setMapelFilter(event.target.value)}
                className="h-11 min-w-0 rounded-lg border border-line bg-primary px-3 text-sm text-th-grey outline-none focus:border-th-grey"
              >
                <option value="">Semua Mapel</option>
                {mapelNilai.map((mapel) => <option key={mapel} value={mapel}>{mapel}</option>)}
              </select>
              <select
                aria-label="Filter periode ujian"
                value={periodeFilter}
                onChange={(event) => setPeriodeFilter(event.target.value)}
                className="h-11 min-w-0 rounded-lg border border-line bg-primary px-3 text-sm text-th-grey outline-none focus:border-th-grey"
              >
                <option value="">Periode Ujian</option>
                <option value="STS">STS</option>
                <option value="SAS">SAS</option>
                <option value="UH">UH</option>
              </select>
              <select
                aria-label="Filter tahun ajaran"
                value={tahunAjaranFilter}
                onChange={(event) => setTahunAjaranFilter(event.target.value)}
                className="h-11 min-w-0 rounded-lg border border-line bg-primary px-3 text-sm text-th-grey outline-none focus:border-th-grey"
              >
                <option value="">Tahun Ajaran</option>
                <option value="2025/2026">2025/2026</option>
                <option value="2026/2027">2026/2027</option>
              </select>
              <ButtonUni
                type="button"
                onClick={() => setGradeFiltersVisible(false)}
                className="h-11 px-3 border border-th-blue-dark"
              >
                Search by filter
              </ButtonUni>
            </div>
          )}
        </>
      ) : (
        <div className="flex min-w-0 w-full flex-wrap items-center gap-2">
          <SearchBar
            placeholder={roleTab === 'guru' ? 'Cari Guru / Mapel...' : 'Cari Siswa...'}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-10 w-full flex-1"
          />

          {roleTab === 'santri' && (
            <>
              <select
                aria-label="Filter kelas"
                value={kelasFilter}
                onChange={(event) => setKelasFilter(event.target.value)}
                className="h-10 w-40 shrink-0 rounded-lg border border-line bg-primary px-3 text-sm text-th-grey outline-none focus:border-th-grey"
              >
                <option value="Semua">Semua Kelas</option>
                {classes.map((c) => <option key={c.id} value={c.name}>Kelas {c.name}</option>)}
              </select>
              <label className="flex h-10 shrink-0 cursor-pointer items-center gap-2 px-2 text-xs text-th-grey">
                <input
                  type="checkbox"
                  checked={suspendedOnly}
                  onChange={(event) => setSuspendedOnly(event.target.checked)}
                  className="size-4 accent-th-rose-dark"
                />
                Hanya tersuspend ({siswaList.filter((s) => s.status === 'Suspended').length})
              </label>
            </>
          )}

        </div>
      )}
    </header>

    {isNilaiPage || roleTab === 'santri' ? (
      <section aria-label="Daftar siswa" className="min-w-0 w-full pb-40">
        {isNilaiPage ? (
            <>
              <div className="mb-3 flex items-center justify-between gap-3">
                <button
                  type="button"
                  aria-pressed={allVisibleStudentsSelected}
                  onClick={toggleSelectAll}
                  className="text-th-grey font-medium cursor-pointer select-none underline underline-offset-2 text-sm"
                >
                  {allVisibleStudentsSelected ? 'Batalkan Pilih Semua' : 'Pilih Semua'}
                </button>
                <ButtonUni
                  type="button"
                  onClick={exportScores}
                  disabled={exporting}
                  className="gap-2 border border-th-blue-dark py-2.5 text-xs font-bold"
                >
                  <i className="fi fi-rr-file-export" aria-hidden="true" />
                  {exporting ? 'Menyiapkan...' : 'Export ke Excel'}
                </ButtonUni>
              </div>
              <div className="w-full overflow-x-auto rounded-2xl">
                <div className="w-max min-w-full">
                  <div
                    style={{
                      gridTemplateColumns: `32px 220px repeat(${Math.max(displayedMapelNilai.length, 1)}, 68px)`,
                    }}
                    className="grid items-center gap-2 rounded-t-2xl bg-th-offgrey/20 p-4 text-sm text-th-grey"
                  >
                    <span aria-hidden="true" />
                    <span>Full name</span>
                    {displayedMapelNilai.map((mapel) => (
                      <span key={mapel} className="text-center">
                        {mapel}
                      </span>
                    ))}
                  </div>
                  {filteredSiswa.length > 0 ? filteredSiswa.map((item, index) => {
                    const studentKey = item.id || item.nis
                    return (
                      <SiswaListItem
                        key={studentKey}
                        siswa={item}
                        mode="nilai"
                        mapelNilai={displayedMapelNilai}
                        showSelection
                        isSelected={selectedStudentIds.includes(studentKey)}
                        onSelect={(id) =>
                          setSelectedStudentIds((current) =>
                            current.includes(id)
                              ? current.filter((selectedId) => selectedId !== id)
                              : [...current, id]
                          )
                        }
                        className={index === filteredSiswa.length - 1 ? 'rounded-b-2xl' : ''}
                      />
                    )
                  }) : (
                    <p className="bg-primary py-8 text-center text-sm text-th-grey">
                      Tidak ada siswa yang cocok dengan pencarian.
                    </p>
                  )}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="grid min-w-[680px] grid-cols-[minmax(260px,2fr)_120px_120px_200px] items-center gap-4 bg-th-offgrey/20 p-4 text-sm text-th-grey rounded-t-2xl">
                <span>Nama</span>
                <span>NIS</span>
                <span>Status</span>
                <span className="text-right">Aksi</span>
              </div>
              {filteredSiswa.length > 0 ? filteredSiswa.map((item, index) => (
                <SiswaListItem
                  key={item.id || item.nis}
                  siswa={item}
                  onActivate={isSuperAdmin ? handleActivateStudent : undefined}
                  onRecap={(student) => showDetail(student, 'recap')}
                  onViolations={(student) => showDetail(student, 'violations')}
                  onDelete={isSuperAdmin ? setDeleteTarget : undefined}
                  className={index === filteredSiswa.length - 1 ? 'rounded-b-2xl' : ''}
                />
              )) : (
                <p className="bg-primary py-8 text-center text-sm text-th-grey rounded-b-2xl">
                  Tidak ada siswa yang cocok dengan pencarian.
                </p>
              )}
            </>
          )}
        </section>
      ) : (
        <section aria-label="Daftar guru" className="flex flex-col gap-3">
          {filteredGuru.length > 0 ? (
            filteredGuru.map((guru) => (
              <article key={guru.id} className="flex items-center gap-3 rounded-2xl bg-primary p-4">
                <img src={guru.avatar || DEFAULT_AVATAR} alt="" onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = DEFAULT_AVATAR }} className="size-11 shrink-0 rounded-xl object-cover" />
                <div className="min-w-0">
                  <h2 className="truncate text-base font-medium">{guru.nama_lengkap}</h2>
                  <p className="text-sm text-th-grey">
                    NIP: {guru.nip || '-'} • Mapel: <span className="font-medium text-ink">{guru.mapel_diampu || 'Belum diatur'}</span>
                  </p>
                </div>
                {/* Mapel yang diampu memberi akses ke ujian mapel itu: hanya pengelola yang boleh mengatur */}
                {isSuperAdmin && (
                  <ButtonUni
                    type="button"
                    onClick={() => {
                      setEditingGuru({ ...guru, subject_ids: guru.subject_ids || [] })
                      setModalMode('edit_mapel')
                    }}
                    className="ml-auto h-10 shrink-0 rounded-lg px-4 text-sm"
                  >
                    Atur Mapel
                  </ButtonUni>
                )}
              </article>
            ))
          ) : (
            <p className="py-8 text-center text-sm text-th-grey">
              Belum ada akun guru terdaftar.
            </p>
          )}
        </section>
      )}
      {importOpen && (
        <ImportSantriDialog
          classes={classes}
          onClose={() => setImportOpen(false)}
          onImported={(message) => {
            setNotice(message)
            setTimeout(() => setNotice(''), 6000)
            fetchData()
          }}
        />
      )}

      <DeleteStudentDialog
        siswa={deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteStudent}
      />

      {modalMode === 'santri' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleTambah} className="flex w-full max-w-sm flex-col gap-3 rounded-2xl border border-line bg-primary p-5">
            <h2 className="text-lg font-bold">Tambah Santri</h2>
            <input type="text" placeholder="Nama Lengkap" value={form.nama_lengkap} onChange={(e) => setForm({ ...form, nama_lengkap: e.target.value })} required className="h-10 rounded-lg border border-line bg-primary px-3 text-xs" />
            <input type="email" placeholder="Email / Gmail Santri" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required className="h-10 rounded-lg border border-line bg-primary px-3 text-xs" />
            <select value={form.class_id} onChange={(e) => setForm({ ...form, class_id: e.target.value })} className="h-10 rounded-lg border border-line bg-primary px-3 text-xs">
              <option value="">-- Pilih Kelas --</option>
              {classes.map((c) => <option key={c.id} value={c.id}>Kelas {c.name}</option>)}
            </select>
            <input type="text" placeholder="Password (kosong = prefix email)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="h-10 rounded-lg border border-line bg-primary px-3 text-xs" />
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setModalMode(null)} className="rounded-lg border border-line px-4 py-2 text-xs">Batal</button>
              <ButtonUni type="submit" className="rounded-lg bg-th-grey px-4 py-2 text-xs text-primary">Simpan</ButtonUni>
            </div>
          </form>
        </div>
      )}

      {modalMode === 'guru' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleTambahGuru} className="flex w-full max-w-md flex-col gap-3 rounded-2xl border border-line bg-primary p-5">
            <h2 className="text-lg font-bold">Tambah Akun Guru</h2>
            <input type="text" placeholder="Nama Lengkap & Gelar (misal: Muhammad Ridwan, A.Md)" value={formGuru.nama_lengkap} onChange={(e) => setFormGuru({ ...formGuru, nama_lengkap: e.target.value })} required className="h-10 rounded-lg border border-line bg-primary px-3 text-xs" />
            <input type="email" placeholder="Email / Gmail Guru" value={formGuru.email} onChange={(e) => setFormGuru({ ...formGuru, email: e.target.value })} required className="h-10 rounded-lg border border-line bg-primary px-3 text-xs" />
            <input type="text" placeholder="Password (default: GuruCBT2026!)" value={formGuru.password} onChange={(e) => setFormGuru({ ...formGuru, password: e.target.value })} className="h-10 rounded-lg border border-line bg-primary px-3 text-xs" />
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-th-grey">Pilih Mata Pelajaran yang Diampu (bisa lebih dari 1):</span>
              <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto rounded-lg border border-line p-2">
                {subjects.map((s) => (
                  <label key={s.id} className="flex cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={formGuru.subject_ids.includes(Number(s.id))}
                      onChange={() => setFormGuru({ ...formGuru, subject_ids: toggleSubjectId(formGuru.subject_ids, s.id) })}
                    />
                    <span>{s.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setModalMode(null)} className="rounded-lg border border-line px-4 py-2 text-xs">Batal</button>
              <ButtonUni type="submit" className="rounded-lg bg-th-grey px-4 py-2 text-xs text-primary">Simpan Guru</ButtonUni>
            </div>
          </form>
        </div>
      )}

      {modalMode === 'edit_mapel' && editingGuru && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={handleSimpanMapelGuru} className="flex w-full max-w-md flex-col gap-3 rounded-2xl border border-line bg-primary p-5">
            <h2 className="text-lg font-bold">Atur Mapel: {editingGuru.nama_lengkap}</h2>
            <div className="grid max-h-48 grid-cols-2 gap-1.5 overflow-y-auto rounded-lg border border-line p-2">
              {subjects.map((s) => (
                <label key={s.id} className="flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={(editingGuru.subject_ids || []).includes(Number(s.id))}
                    onChange={() => setEditingGuru({ ...editingGuru, subject_ids: toggleSubjectId(editingGuru.subject_ids || [], s.id) })}
                  />
                  <span>{s.name}</span>
                </label>
              ))}
            </div>
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setModalMode(null)} className="rounded-lg border border-line px-4 py-2 text-xs">Batal</button>
              <ButtonUni type="submit" className="rounded-lg bg-th-grey px-4 py-2 text-xs text-primary">Simpan Mapel</ButtonUni>
            </div>
          </form>
        </div>
      )}
    </>
  )
}

export default DataSiswa

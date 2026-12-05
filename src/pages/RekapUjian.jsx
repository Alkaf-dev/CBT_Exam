import { useEffect, useState } from 'react'
import { CardUni } from '../components/atom/Card'
import { SegmentedControl, SegmentedOption } from '../components/atom/SegmentControl'
import { StatusUni } from '../components/atom/Status'
import { ButtonUni } from '../components/atom/Button'
import BackIcon from '../components/atom/CustomIcons'
import { apiRequest } from '../api/client'
import { useCBTStore } from '../data/store/useCBTStore'


// Nilai = poin yang diperoleh; persen (poin / poin maksimal) hanya untuk tinggi grafik & garis KKM
const toNilaiItem = (mapel, r) => {
  if (!r) return { mapel, nilai: null, persen: 0, tuntas: false }
  const nilai = Number(r.nilai)
  const maks = Number(r.max_poin)
  return {
    mapel,
    nilai,
    persen: maks > 0 ? (Number(r.total_poin ?? nilai) / maks) * 100 : 0,
    tuntas: r.status === 'lulus',
  }
}

function RekapUjian({ student, onBack }) {
  const [jenisUjian, setJenisUjian] = useState('SAS')
  const [subjects, setSubjects] = useState([])
  const [results, setResults] = useState([])
  const userData = useCBTStore((state) => state.userData)

  useEffect(() => {
    const resUrl = student?.student_id
      ? `/sessions/results.php?student_id=${student.student_id}`
      : '/sessions/results.php'

    Promise.all([
      apiRequest('/academic/master.php'),
      apiRequest(resUrl),
    ]).then(([resMaster, resResults]) => {
      setSubjects(resMaster.data?.subjects || [])
      const allRes = resResults.data || []
      setResults(
        student?.nis
          ? allRes.filter((r) => String(r.nis) === String(student.nis))
          : allRes
      )
    }).catch(() => {})
  }, [student])

  const kelasLabel = student?.kelas || userData?.kelas || 'XII'
  const resultsByType = results.filter((r) => (r.tipe || 'SAS') === jenisUjian)

  const nilaiMapel = subjects.length > 0
    ? subjects.map((subj) => {
        const found = resultsByType.find((r) => r.kode === subj.kode || r.mapel === subj.name)
        return toNilaiItem(subj.name, found)
      })
    : resultsByType.map((r) => toNilaiItem(r.mapel, r))

  const hasilTersedia = nilaiMapel.some((item) => item.nilai !== null)
  const lulus = nilaiMapel.filter((item) => item.nilai !== null && item.tuntas).length
  const remedial = nilaiMapel.filter((item) => item.nilai !== null && !item.tuntas).length
  const nilaiTersedia = nilaiMapel.filter((item) => item.nilai !== null)
  const rataRata = nilaiTersedia.length
    ? Math.round((nilaiTersedia.reduce((total, item) => total + item.nilai, 0) / nilaiTersedia.length) * 100) / 100
    : 0

  const handleExport = () => {
    const csv = [
      ['Mata pelajaran', 'Nilai'],
      ...nilaiMapel.map((item) => [item.mapel, item.nilai ?? 'Belum ada nilai']),
    ].map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\n')
    const file = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = `rekap-${jenisUjian.toLowerCase()}-${student?.nis || 'siswa'}.csv`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  return (
    <>
      {student ? (
        <header className="flex flex-col gap-8">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 text-sm font-bold text-th-grey"
          >
            Kembali ke Daftar Siswa
            <BackIcon className="size-6" />
          </button>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img src={student.avatar} alt="" className="size-12 rounded-xl object-cover" />
              <div>
                <h1 className="text-base font-semibold">
                  {typeof student.nama === 'object' ? student.nama.lengkap : student.nama}
                </h1>
                <p className="text-xs text-th-grey">Kelas {student.kelas}</p>
              </div>
            </div>
            <ButtonUni type="button" onClick={handleExport} className="gap-4 px-4 py-3 border border-th-blue-dark">
              <i className="fi fi-rr-file-export text-base/[70%]" aria-hidden="true" />
              Export
            </ButtonUni>
          </div>
        </header>
      ) : (
        <header className="flex flex-col gap-1">
          <p className="text-lg font-medium text-th-gray">Kelas {kelasLabel} Semester I</p>
          <h1 className="text-4xl font-bold font-title">Rekapitulasi Ujian</h1>
        </header>
      )}
      <section className="grid h-85 grid-cols-1 overflow-hidden rounded-2xl bg-primary md:grid-cols-[1fr_3fr]">
        <div className="flex flex-col justify-between gap-6 border-line p-4 md:border-r-[1.2px]">
          <SegmentedControl
            value={jenisUjian}
            onChange={setJenisUjian}
            className="w-full"
          >
            <SegmentedOption value="SAS" className="w-1/2">SAS</SegmentedOption>
            <SegmentedOption value="STS" className="w-1/2">STS</SegmentedOption>
          </SegmentedControl>

          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-lg font-medium leading-tight">Hasil Nilai</p>
              <p className="text-lg font-semibold leading-tight">{jenisUjian}-{kelasLabel}</p>
            </div>
            <StatusUni className="px-3 py-1 text-[10px] border-th-blue-dark text-th-blue-darker">
              Baik
            </StatusUni>
          </div>
        </div>

        <div className="min-w-0 p-5">
          <div
            className="flex h-full min-w-0 flex-col pt-0"
            role="img"
            aria-label={`Grafik nilai ${jenisUjian}: ${hasilTersedia ? `${nilaiMapel.length} mata pelajaran` : 'belum ada hasil'}`}
          >
            <div className="relative flex min-h-0 flex-1 items-end gap-3 pl-10">
              <div
                className="absolute left-0 right-0 z-20 border-t-[1.2px] border-th-blue"
                style={{ bottom: '64%' }}
              >
                <span className="absolute -top-6 left-0 text-[10px] font-medium">KKM</span>
              </div>
              {nilaiMapel.map((item) => {
                const tinggiBatang = item.nilai === null
                  ? 8
                  : Math.max(8, item.persen * 1.6 - 60)

                return (
                  <div
                    key={item.mapel}
                    className="relative z-10 flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                    title={`${item.mapel}: ${item.nilai}`}
                  >
                    <div className="flex h-full w-full items-end">
                      <div
                        className={`w-full rounded-full ${
                          item.nilai === null
                            ? 'bg-th-offgrey'
                            : item.tuntas
                            ? 'border border-th-blue-dark bg-linear-180 from-th-blue to-th-blue-dark'
                            : 'border border-th-rose-dark bg-linear-180 from-th-rose to-th-rose-dark'
                        }`}
                        style={{ height: `${tinggiBatang}%` }}
                      />
                    </div>
                    <span className="mt-2 h-3 border-l border-th-offgrey" />
                  </div>
                )
              })}
            </div>
            <div className="mt-1 flex gap-3 pl-10">
              {nilaiMapel.map((item) => (
                <span key={item.mapel} className="min-w-0 flex-1 truncate text-center text-[10px] text-th-gray">
                  {item.mapel}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="-mt-9 grid grid-cols-1 gap-6 md:grid-cols-[3fr_1fr]">
        <div className="grid h-60 grid-cols-1 overflow-hidden rounded-2xl sm:grid-cols-3">
          <CardUni className="h-full p-6 border-line">
            <p className="text-xl font-medium text-th-gray">Total Ujian</p>
            <p className="mt-auto text-8xl font-semibold leading-none text-th-grey">
              {nilaiMapel.length}
            </p>
          </CardUni>
          <CardUni className="h-full rounded-r-none p-6 border-x-[1.2px] border-line">
            <p className="text-xl font-medium text-th-gray">Lulus</p>
            <p className="mt-auto bg-linear-180 from-th-blue to-th-blue-dark bg-clip-text text-8xl font-semibold leading-none text-transparent">
              {lulus}
            </p>
          </CardUni>
          <CardUni className="h-full rounded-l-none p-6">
            <p className="text-xl font-medium text-th-gray">Remedial</p>
            <p className="mt-auto bg-linear-180 from-th-rose to-th-rose-dark bg-clip-text text-8xl font-semibold leading-none text-transparent">
              {remedial}
            </p>
          </CardUni>
        </div>

        <div className="flex flex-col items-center justify-center gap-2 py-4">
          <p className="text-xl font-medium text-th-gray">Rata-rata</p>
          <p className="text-lg text-th-offgrey">{jenisUjian}-{kelasLabel}</p>
          <div
            className="relative flex size-31 items-center justify-center rounded-full"
            style={{
              background: 'conic-gradient(var(--th-blue) 0deg 300deg, white 300deg 360deg)',
            }}
            aria-label={`Nilai rata-rata ${rataRata}`}
          >
            <div className="absolute inset-1 flex items-center justify-center rounded-full bg-primary text-[50px] font-medium text-th-gray">
              {rataRata}
            </div>
          </div>
        </div>
      </section>
    </>
  )
}

export default RekapUjian

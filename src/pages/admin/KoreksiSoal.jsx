import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { apiRequest } from '../../api/client'
import { useTransitionNavigate } from '../../context/TransitionContext'

const formatPoin = (n) => String(Math.round(Number(n) * 100) / 100)
const PRAKTEK_ID = 'praktek'

// Koreksi per soal: semua jawaban santri untuk satu soal esai/isian dinilai berurutan
function KoreksiSoal() {
  const { examId } = useParams()
  const transitionNavigate = useTransitionNavigate()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [activeId, setActiveId] = useState(null)
  const [edits, setEdits] = useState({}) // { session_id: '5' } untuk soal aktif
  const [onlyPending, setOnlyPending] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')

  const [praktek, setPraktek] = useState(null) // ringkasan nilai praktek (mapel IT)
  const [praktekMaks, setPraktekMaks] = useState(null) // poin maksimal praktek yang sedang diubah

  const load = useCallback(() => apiRequest(`/sessions/grading.php?exam_id=${examId}`)
    .then(async (res) => {
      if (res.data?.exam?.praktek) {
        const pr = await apiRequest(`/sessions/praktek.php?exam_id=${examId}`).catch(() => null)
        setPraktek(pr?.data || null)
      } else {
        setPraktek(null)
      }
      setData(res.data)
      setError('')
      return res.data
    })
    .catch((err) => setError(err.message || 'Gagal memuat jawaban.')), [examId])

  useEffect(() => {
    const first = setTimeout(load, 0)
    return () => clearTimeout(first)
  }, [load])

  // Nilai praktek tampil sebagai item terakhir di daftar soal
  const soalList = useMemo(() => {
    const list = data?.soal || []
    if (!praktek) return list
    const belum = praktek.peserta.filter((p) => p.poin_praktek === null).length
    return [...list, {
      id: PRAKTEK_ID,
      isPraktek: true,
      max_poin: Number(praktek.poin_praktek_maks) || 0,
      belum_dinilai: Number(praktek.poin_praktek_maks) > 0 ? belum : praktek.peserta.length,
      jawaban: praktek.peserta.map((p) => ({
        session_id: p.session_id,
        nama: p.nama_santri,
        kelas: p.kelas,
        nis: p.nis,
        dinilai: p.poin_praktek !== null,
        terjawab: true,
        poin: p.poin_praktek,
        rincian: `Pilgan ${formatPoin(p.poin_pilgan)} · Essai ${formatPoin(p.poin_essai)} · Total ${formatPoin(p.nilai)} / ${formatPoin(p.max_poin)}`,
      })),
    }]
  }, [data, praktek])
  // Soal aktif: pilihan pengguna, atau soal pertama yang masih perlu dinilai
  const active = soalList.find((q) => q.id === activeId)
    || soalList.find((q) => q.belum_dinilai > 0)
    || soalList[0]
    || null

  const isPraktek = active?.id === PRAKTEK_ID
  const maksDirty = isPraktek && praktekMaks !== null
  const maxPoin = isPraktek && praktekMaks !== null ? Number(praktekMaks) || 0 : Number(active?.max_poin) || 0
  const dirtyCount = Object.keys(edits).length + (maksDirty ? 1 : 0)

  const pickQuestion = (id) => {
    if (dirtyCount > 0 && !window.confirm('Ada nilai yang belum disimpan. Pindah soal tanpa menyimpan?')) return
    setEdits({})
    setPraktekMaks(null)
    setActiveId(id)
  }

  const setPoin = (sessionId, value) => {
    setEdits((prev) => ({ ...prev, [sessionId]: value }))
  }

  const save = async (goNext = false) => {
    if (!active || dirtyCount === 0) {
      if (goNext) goToNext()
      return
    }
    setSaving(true)
    if (isPraktek) {
      try {
        if (maxPoin < 0 || maxPoin > 1000) throw new Error('Poin maksimal praktek harus antara 0 dan 1000.')
        const nilai = Object.entries(edits).map(([sid, v]) => ({
          session_id: Number(sid),
          poin_praktek: v === '' ? null : Number(v),
        }))
        const bad = nilai.find((n) => n.poin_praktek !== null && (!Number.isFinite(n.poin_praktek) || n.poin_praktek < 0 || n.poin_praktek > maxPoin))
        if (bad) throw new Error(maxPoin > 0 ? `Nilai praktek harus antara 0 dan ${formatPoin(maxPoin)}.` : 'Isi dulu poin maksimal praktek.')
        await apiRequest('/sessions/praktek.php', {
          method: 'PUT',
          body: { exam_id: Number(examId), poin_praktek_maks: maxPoin, nilai },
        })
        setEdits({})
        setPraktekMaks(null)
        setNotice(`Nilai praktek tersimpan untuk ${nilai.length} santri.`)
        setTimeout(() => setNotice(''), 4000)
        await load()
      } catch (err) {
        setNotice(err.message || 'Gagal menyimpan nilai praktek.')
      } finally {
        setSaving(false)
      }
      return
    }
    try {
      const grades = Object.entries(edits)
        .filter(([, v]) => v !== '' && Number.isFinite(Number(v)))
        .map(([sid, v]) => ({ session_id: Number(sid), poin: Number(v) }))
      await apiRequest('/sessions/grading.php', {
        method: 'POST',
        body: { exam_id: Number(examId), question_id: active.id, grades },
      })
      setEdits({})
      setNotice(`Nilai Soal ${active.urutan} tersimpan untuk ${grades.length} santri.`)
      setTimeout(() => setNotice(''), 4000)
      const fresh = await load()
      if (goNext && fresh) goToNext(fresh.soal)
    } catch (err) {
      setNotice(err.message || 'Gagal menyimpan nilai.')
    } finally {
      setSaving(false)
    }
  }

  const goToNext = (list = soalList) => {
    const idx = list.findIndex((q) => q.id === active?.id)
    const next = list.slice(idx + 1).find((q) => q.belum_dinilai > 0) || list[idx + 1]
    if (next) {
      setEdits({})
      setPraktekMaks(null)
      setActiveId(next.id)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const answers = (active?.jawaban || []).filter((a) => !onlyPending || !a.dinilai)
  const totalBelum = soalList.reduce((n, q) => n + q.belum_dinilai, 0)

  const examLabel = data?.exam ? [data.exam.mapel || data.exam.judul, data.exam.tipe].filter(Boolean).join(' · ') : ''

  return (
    <>
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => transitionNavigate('/admin/daftar-ujian')}
            className="flex w-fit cursor-pointer items-center gap-2 text-sm text-th-grey hover:text-ink"
          >
            <i className="fi fi-rr-arrow-left text-xs" aria-hidden="true" /> Daftar Ujian
          </button>
          <h1 className="font-title text-4xl font-bold">Koreksi per Soal</h1>
          <p className="text-sm text-th-grey">
            {examLabel}{data && ` · ${totalBelum > 0 ? `${totalBelum} jawaban belum dinilai` : 'semua jawaban sudah dinilai'}`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => transitionNavigate(`/admin/daftar-ujian/${examId}?tab=jawaban`)}
          className="flex h-10 w-fit cursor-pointer items-center gap-2 rounded-xl border border-line bg-primary px-4 text-sm text-th-grey hover:bg-page"
        >
          <i className="fi fi-rr-users" aria-hidden="true" /> Lihat per santri
        </button>
      </header>

      {error && <p role="alert" className="rounded-lg bg-th-rose/20 px-3 py-2 text-sm text-th-rose-darker">{error}</p>}

      {!data ? (
        !error && <p className="text-sm text-th-grey">Memuat...</p>
      ) : soalList.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-6 py-12 text-center text-th-grey">
          <i className="fi fi-rr-list-check text-3xl text-th-offgrey" aria-hidden="true" />
          <p className="text-lg font-medium">Tidak ada soal esai atau isian</p>
          <p className="text-sm">Soal pilihan ganda sudah dinilai otomatis.</p>
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[240px_1fr]">
          <nav aria-label="Daftar soal" className="flex flex-col gap-1 rounded-2xl border border-line bg-primary p-2 lg:sticky lg:top-4">
            {soalList.map((q) => {
              const isActive = q.id === active?.id
              return (
                <button
                  key={q.id}
                  type="button"
                  aria-current={isActive ? 'true' : undefined}
                  onClick={() => pickQuestion(q.id)}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm ${isActive ? 'bg-th-blue/40 font-semibold text-th-blue-darker' : 'text-th-grey hover:bg-page'}`}
                >
                  {q.isPraktek ? (
                    <span>
                      Nilai Praktek
                      <span className="ml-2 text-xs font-normal">IT</span>
                    </span>
                  ) : (
                    <span>
                      Soal {q.urutan}
                      <span className="ml-2 text-xs font-normal capitalize">{q.tipe}</span>
                    </span>
                  )}
                  {q.belum_dinilai > 0 ? (
                    <span className="rounded-full bg-th-yellow/60 px-2 py-0.5 text-xs font-semibold text-ink">{q.belum_dinilai}</span>
                  ) : (
                    <i className="fi fi-rr-check text-xs text-th-green-dark" aria-label="Sudah dinilai" />
                  )}
                </button>
              )
            })}
          </nav>

          {active && (
            <section aria-labelledby="judul-soal" className="flex min-w-0 flex-col gap-4">
              {isPraktek ? (
                <div className="flex flex-col gap-3 rounded-2xl border border-line bg-primary p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 id="judul-soal" className="text-lg font-semibold">Nilai Praktek</h2>
                    <label className="flex items-center gap-2 text-sm text-th-grey">
                      Poin maksimal
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={1000}
                        aria-label="Poin maksimal praktek"
                        value={praktekMaks !== null ? praktekMaks : (active.max_poin > 0 ? formatPoin(active.max_poin) : '')}
                        onChange={(e) => setPraktekMaks(e.target.value)}
                        className="h-9 w-20 rounded-lg border border-line bg-primary px-2 text-right text-sm font-semibold tabular-nums outline-none focus:border-th-blue-dark"
                      />
                    </label>
                  </div>
                  <p className="text-base">Isi nilai praktek tiap santri. Nilai akhir = Pilgan + Essai + Praktek.</p>
                  {maxPoin <= 0 && (
                    <p className="rounded-lg bg-th-yellow/40 px-3 py-2 text-sm">Isi dulu poin maksimal praktek, misalnya 30.</p>
                  )}
                </div>
              ) : (
              <div className="flex flex-col gap-3 rounded-2xl border border-line bg-primary p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="judul-soal" className="text-lg font-semibold">Soal {active.urutan}</h2>
                  <span className="text-sm text-th-grey">
                    Poin maksimal <b className="text-ink">{formatPoin(active.max_poin)}</b>
                    {!active.manual && ' · dinilai otomatis, bisa diubah'}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-base">{active.pertanyaan}</p>
                {active.gambar && <img src={active.gambar} alt="Gambar soal" className="max-h-56 w-fit rounded-xl object-contain" />}
                {active.kunci && (
                  <p className="rounded-lg bg-th-green/20 px-3 py-2 text-sm">
                    <span className="text-th-grey">Kunci / pedoman: </span>{active.kunci}
                  </p>
                )}
              </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-th-grey">
                  <input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} className="size-4 accent-th-blue-dark" />
                  Hanya yang belum dinilai ({active.belum_dinilai})
                </label>
                <span className="text-xs text-th-grey">Tekan Enter untuk pindah ke santri berikutnya</span>
              </div>

              {notice && <p role="status" className="rounded-lg bg-th-green/25 px-3 py-2 text-sm text-ink">{notice}</p>}

              {answers.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-line px-5 py-8 text-center text-sm text-th-grey">
                  {active.jawaban.length === 0 ? 'Belum ada santri yang mengumpulkan ujian ini.' : 'Semua jawaban untuk soal ini sudah dinilai.'}
                </p>
              ) : (
                <ol className="flex flex-col gap-2">
                  {answers.map((a, i) => {
                    const edited = edits[a.session_id] !== undefined
                    const value = edited ? edits[a.session_id] : (a.dinilai || !a.terjawab ? formatPoin(a.poin) : '')
                    const half = Math.round((maxPoin / 2) * 100) / 100
                    return (
                      <li key={a.session_id} className={`flex flex-col gap-3 rounded-2xl border bg-primary p-4 md:flex-row md:items-start ${edited ? 'border-th-blue-dark' : 'border-line'}`}>
                        <div className="flex min-w-0 flex-1 flex-col gap-2">
                          <p className="flex flex-wrap items-center gap-x-2 text-sm">
                            <span className="font-medium">{a.nama}</span>
                            <span className="text-xs text-th-grey">{[a.kelas && `Kelas ${a.kelas}`, a.nis && `NIS ${a.nis}`].filter(Boolean).join(' · ')}</span>
                            {!a.dinilai && !edited && <span className="rounded-full bg-th-yellow/50 px-2 py-0.5 text-xs text-ink">Belum dinilai</span>}
                          </p>
                          {isPraktek ? (
                            <p className="text-xs text-th-grey">{a.rincian}</p>
                          ) : a.terjawab ? (
                            <p className="whitespace-pre-wrap rounded-lg bg-page px-3 py-2 text-sm">{a.jawaban}</p>
                          ) : (
                            <p className="text-sm italic text-th-offgrey">Tidak dijawab</p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {[{ l: '0', v: 0 }, { l: '½', v: half }, { l: 'Penuh', v: maxPoin }].map((b) => (
                            <button
                              key={b.l}
                              type="button"
                              onClick={() => setPoin(a.session_id, formatPoin(b.v))}
                              className={`h-9 cursor-pointer rounded-lg border px-2.5 text-xs font-medium ${value !== '' && Number(value) === Number(b.v) ? 'border-th-blue-dark bg-th-blue/40 text-th-blue-darker' : 'border-line text-th-grey hover:bg-page'}`}
                            >
                              {b.l}
                            </button>
                          ))}
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            max={maxPoin}
                            step="0.5"
                            aria-label={`Poin ${a.nama}`}
                            data-grade-index={i}
                            value={value}
                            onChange={(e) => setPoin(a.session_id, e.target.value)}
                            onBlur={(e) => {
                              const v = e.target.value
                              if (v !== '' && Number(v) > maxPoin) setPoin(a.session_id, formatPoin(maxPoin))
                              if (v !== '' && Number(v) < 0) setPoin(a.session_id, '0')
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                document.querySelector(`[data-grade-index="${i + 1}"]`)?.focus()
                              }
                            }}
                            className="h-9 w-16 rounded-lg border border-line bg-primary px-2 text-right text-sm tabular-nums outline-none focus:border-th-blue-dark"
                          />
                          <span className="text-xs text-th-grey">/ {formatPoin(maxPoin)}</span>
                        </div>
                      </li>
                    )
                  })}
                </ol>
              )}

              <div className="sticky bottom-4 flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-line bg-primary/95 p-3 shadow-sm backdrop-blur">
                <span className="mr-auto px-2 text-sm text-th-grey">
                  {dirtyCount > 0 ? `${dirtyCount} nilai belum disimpan` : 'Tidak ada perubahan'}
                </span>
                <button
                  type="button"
                  disabled={saving || dirtyCount === 0}
                  onClick={() => save(false)}
                  className="h-10 cursor-pointer rounded-xl border border-line px-4 text-sm text-th-grey hover:bg-page disabled:cursor-default disabled:opacity-50"
                >
                  Simpan
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => save(true)}
                  className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-th-blue-dark bg-th-blue px-4 text-sm font-semibold text-th-blue-darker hover:brightness-95 disabled:cursor-wait disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : isPraktek ? 'Simpan nilai praktek' : dirtyCount > 0 ? 'Simpan & soal berikutnya' : 'Soal berikutnya'}
                  <i className="fi fi-rr-arrow-right text-xs" aria-hidden="true" />
                </button>
              </div>
            </section>
          )}
        </div>
      )}
    </>
  )
}

export default KoreksiSoal

import { useEffect, useState } from 'react'
import { CardUni } from '../../components/atom/Card'
import { ButtonUni } from '../../components/atom/Button'
import { apiRequest } from '../../api/client'

const fmt = (n) => (Math.round(Number(n || 0) * 100) / 100).toLocaleString('id-ID')
const inputClass =
  'h-10 w-24 rounded-lg border border-line bg-primary px-3 text-right text-sm text-ink outline-none focus:border-th-grey'

/**
 * Input nilai praktek (mapel IT) untuk semua peserta satu ujian.
 * Nilai akhir = Pilgan + Essai + Praktek.
 */
export default function PraktekPanel({ examId, onSaved }) {
  const [data, setData] = useState(null)
  const [maks, setMaks] = useState('')
  const [edits, setEdits] = useState({}) // session_id -> string
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState({ type: '', text: '' })

  const apply = (d) => {
    setData(d)
    setMaks(d.poin_praktek_maks > 0 ? String(d.poin_praktek_maks) : '')
    setEdits({})
  }

  useEffect(() => {
    apiRequest(`/sessions/praktek.php?exam_id=${examId}`)
      .then((res) => apply(res.data))
      .catch((err) => setNotice({ type: 'error', text: err.message || 'Gagal memuat nilai praktek.' }))
  }, [examId])

  if (!data) {
    return <p className="rounded-2xl bg-primary py-10 text-center text-sm text-th-grey">{notice.text || 'Memuat nilai praktek...'}</p>
  }

  const maksNum = Number(maks) || 0
  const valueOf = (p) => (p.session_id in edits ? edits[p.session_id] : p.poin_praktek ?? '')
  const invalid = (v) => v !== '' && (Number.isNaN(Number(v)) || Number(v) < 0 || Number(v) > maksNum)
  const anyInvalid = data.peserta.some((p) => invalid(String(valueOf(p))))
  const dirty = Object.keys(edits).length > 0 || maksNum !== Number(data.poin_praktek_maks)
  const maksTotal = data.maks_pilgan + data.maks_essai + maksNum

  const save = async () => {
    setSaving(true)
    setNotice({ type: '', text: '' })
    try {
      const res = await apiRequest('/sessions/praktek.php', {
        method: 'PUT',
        body: {
          exam_id: Number(examId),
          poin_praktek_maks: maksNum,
          nilai: Object.entries(edits).map(([sid, v]) => ({ session_id: Number(sid), poin_praktek: v === '' ? null : Number(v) })),
        },
      })
      apply(res.data)
      setNotice({ type: 'ok', text: 'Nilai praktek disimpan. Nilai akhir santri sudah diperbarui.' })
      onSaved?.()
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Gagal menyimpan nilai praktek.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="flex flex-col gap-4 pb-10">
      <CardUni className="h-max flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-medium">Nilai Praktek</h2>
          <p className="text-sm text-th-grey">
            Nilai akhir = Pilgan (maks {fmt(data.maks_pilgan)}) + Essai (maks {fmt(data.maks_essai)}) + Praktek (maks {fmt(maksNum)}) ={' '}
            <b className="text-ink">maks {fmt(maksTotal)} poin</b>
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs text-th-grey">
            Poin maksimal praktek
            <input
              type="number"
              min="0"
              max="1000"
              step="0.5"
              value={maks}
              onChange={(e) => setMaks(e.target.value)}
              placeholder="mis. 30"
              className={inputClass}
            />
          </label>
          <ButtonUni
            type="button"
            onClick={save}
            disabled={saving || !dirty || anyInvalid}
            className="h-10 rounded-lg bg-th-blue px-4 text-xs font-bold text-th-blue-darker"
          >
            {saving ? 'Menyimpan...' : 'Simpan Nilai Praktek'}
          </ButtonUni>
        </div>
      </CardUni>

      {notice.text && (
        <p role={notice.type === 'error' ? 'alert' : 'status'} className={`text-sm ${notice.type === 'error' ? 'text-th-rose-darker' : 'text-th-green-dark'}`}>
          {notice.text}
        </p>
      )}
      {maksNum <= 0 && (
        <p className="text-sm text-th-grey">Isi dulu poin maksimal praktek sebelum memasukkan nilai.</p>
      )}

      {data.peserta.length === 0 ? (
        <p className="rounded-2xl bg-primary py-10 text-center text-sm text-th-grey">Belum ada santri yang mengumpulkan ujian ini.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-primary">
          <table className="w-full min-w-160 text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-th-grey">
                <th className="px-4 py-3 font-medium">No</th>
                <th className="px-4 py-3 font-medium">Nama Santri</th>
                <th className="px-4 py-3 font-medium">Kelas</th>
                <th className="px-4 py-3 text-right font-medium">Pilgan</th>
                <th className="px-4 py-3 text-right font-medium">Essai</th>
                <th className="px-4 py-3 text-right font-medium">Praktek</th>
                <th className="px-4 py-3 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {data.peserta.map((p, i) => {
                const v = String(valueOf(p))
                const bad = invalid(v)
                const total = p.poin_pilgan + p.poin_essai + (bad || v === '' ? 0 : Number(v))
                return (
                  <tr key={p.session_id} className="border-b border-line last:border-b-0">
                    <td className="px-4 py-2 text-th-grey">{i + 1}</td>
                    <td className="px-4 py-2">
                      {p.nama_santri}
                      {data.ada_soal_manual && p.session_status === 'submitted' && (
                        <span className="ml-2 rounded-full bg-th-yellow/50 px-2 py-0.5 text-xs text-ink">esai belum dikoreksi</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-th-grey">{p.kelas || '-'}</td>
                    <td className="px-4 py-2 text-right">{fmt(p.poin_pilgan)}</td>
                    <td className="px-4 py-2 text-right">{fmt(p.poin_essai)}</td>
                    <td className="px-4 py-2 text-right">
                      <input
                        type="number"
                        min="0"
                        max={maksNum}
                        step="0.5"
                        disabled={maksNum <= 0}
                        aria-label={`Nilai praktek ${p.nama_santri}`}
                        aria-invalid={bad}
                        value={v}
                        onChange={(e) => setEdits((cur) => ({ ...cur, [p.session_id]: e.target.value }))}
                        placeholder="-"
                        className={`${inputClass} ${bad ? 'border-th-rose-dark bg-th-rose/20' : ''} disabled:opacity-50`}
                      />
                    </td>
                    <td className="px-4 py-2 text-right font-semibold">{fmt(total)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {anyInvalid && <p role="alert" className="text-sm text-th-rose-darker">Nilai praktek harus antara 0 dan {fmt(maksNum)}.</p>}
    </section>
  )
}

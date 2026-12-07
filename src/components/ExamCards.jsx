import { CardUni } from './atom/Card'
import { StatusUni } from './atom/Status'
import { ButtonUni } from './atom/Button'
import { formatTanggal, labelUjian } from '../data/dummy'

/**
 * @param {Object} props
 * @param {'card' | 'list'} [props.cardStyle] - Tipe tampilan kartu ('card' atau 'list')
 * @param {Object} props.examData - Data tunggal ujian dari array/API
 * @param {Function} [props.onAction] - Function callback saat tombol diklik (misal: buka popup)
 */
export function ExamCard({
  cardStyle = 'card',
  examData = {},
  onAction,
  actionLabel,
  actionClassName = '',
  examLabelOverride,
  extraAction = null, // elemen tambahan di samping tombol utama (mode list), mis. tombol Aktivasi
  actionDisabled = false, // tombol tampil tapi tidak bisa diklik (mis. ujian santri yang sudah dikerjakan)
}) {
  const isList = cardStyle === 'list'
  // remedial = derived (dari hasil ujian), di-override jadi "status tampilan"
  const baseStatus = examData.isRemedial
    ? 'remedial'
    : examData.status === 'active'
      ? 'aktif'
      : examData.status === 'finished'
        ? 'selesai'
        : examData.status || 'draft'
  // Aktif tetapi jam mulainya belum tiba (menurut jam server saat data dimuat)
  const status = baseStatus === 'aktif' && Number(examData.detik_menuju_mulai) > 0 ? 'terjadwal' : baseStatus

  // Konfigurasi style & teks berdasarkan status ujian
  const STATUS_CONFIG = {
    selesai: {
      label: 'Ujian Selesai',
      btnText: 'Lihat Hasil',
      statusClass: 'bg-th-blue text-th-blue-darker border-th-blue-dark',
      cardBorder: 'border-th-blue',
      icon: 'fi-sr-check',
      iconColor: 'text-th-blue-dark',
      dotBg: isList
        ? 'bg-th-green border-th-green-dark'
        : 'bg-th-blue border-th-blue-dark',
      btnClass: isList
        ? 'border-none bg-th-green text-th-green-darker border-[1.2px] border-th-green-dark text-sm /[90%] font-bold self-stretch w-41'
        : 'border-none text-xs font-semibold',
      showBtnInCard: true,
    },
    aktif: {
      label: 'Sedang Berlangsung',
      btnText: 'Mulai Ujian',
      statusClass: 'bg-th-rose text-th-rose-darker border-th-rose-dark',
      cardBorder: 'border-th-rose',
      icon: 'fi-sr-arrow-up-right',
      iconColor: 'text-th-rose-dark',
      dotBg: 'bg-th-blue border-th-blue-dark',
      btnClass: `border-none ${isList ? 'text-sm/[90%] font-bold self-stretch w-41 bg-th-blue text-th-blue-darker' : 'text-xs font-semibold bg-th-rose text-th-rose-darker'}`,
      showBtnInCard: true,
    },
    terjadwal: {
      label: 'Terjadwal',
      btnText: 'Lihat Jadwal',
      statusClass: 'bg-transparent text-th-grey border-line',
      cardBorder: 'border-line',
      icon: 'fi-rr-clock',
      iconColor: 'text-th-offgrey',
      dotBg: 'bg-th-blue border-th-blue-dark',
      btnClass: `border-none ${isList ? 'text-sm/[90%] font-bold self-stretch w-41 bg-th-blue text-th-blue-darker' : 'text-xs font-semibold bg-page text-th-grey border-[1.2px] border-line'}`,
      showBtnInCard: true,
    },
    remedial: {
      label: 'Remedial',
      btnText: 'Ajukan Remedial',
      statusClass: 'bg-th-rose text-th-rose-darker border-th-rose-dark',
      cardBorder: 'border-th-rose',
      icon: 'fi-sr-arrow-up-right',
      iconColor: 'text-th-rose-dark',
      dotBg: 'bg-th-rose border-th-rose-dark',
      btnClass: isList
        ? 'border-none bg-th-rose text-th-rose-darker text-sm /[90%] font-bold self-stretch w-41'
        : 'text-xs font-semibold',
      showBtnInCard: true,
    },
    'draft': {
      label: 'Belum Mulai',
      btnText: 'Belum Mulai',
      statusClass: 'bg-transparent text-th-grey border-line',
      cardBorder: 'border-line',
      icon: 'fi-rr-clock',
      iconColor: 'text-th-offgrey',
      dotBg: 'bg-page border-line',
      btnClass: 'bg-transparent text-th-grey border-[1.2px] border-line text-sm /[90%] font-bold self-stretch w-41 cursor-not-allowed',
      showBtnInCard: false,
    },
  }

  const config = STATUS_CONFIG[status] || STATUS_CONFIG['draft']
  const examLabel = examLabelOverride ?? labelUjian(examData).replace(/^\[|\]$/g, '')
  const examDate = formatTanggal(examData.tanggal, { month: 'short' }).replace(' Sep ', ' Sept ')

  const hitungDurasiMenit = () => {
    if (examData.jam_mulai && examData.jam_selesai) {
      const [h1, m1] = String(examData.jam_mulai).split(':').map(Number)
      const [h2, m2] = String(examData.jam_selesai).split(':').map(Number)
      const diff = (h2 * 60 + m2) - (h1 * 60 + m1)
      if (diff > 0) return diff
    }
    return Number(examData.durasi) || 0
  }

  const durasiMenit = hitungDurasiMenit()
  const jamTeks = examData.jam
    ? examData.jam
    : examData.jam_mulai && examData.jam_selesai
      ? `${String(examData.jam_mulai).slice(0, 5)} - ${String(examData.jam_selesai).slice(0, 5)} (${durasiMenit} Menit)`
      : durasiMenit > 0
        ? `${durasiMenit} Menit`
        : '00:00'

  const examMeta = isList
    ? `${examDate}${examDate ? ', ' : ''}${jamTeks}`
    : jamTeks

  const handleClick = () => {
    if (actionDisabled || (status === 'draft' && !onAction)) return
    if (onAction) onAction(examData)
  }

  return (
    <CardUni
      className={`${
        isList
          ? 'relative flex-row justify-between h-max'
          : `relative h-48 overflow-hidden justify-between items-start border-[1.2px] ${config.cardBorder}`
      }`}
    >
      {!isList && (
        <i
          aria-hidden="true"
          className={`fi ${config.icon} pointer-events-none absolute -bottom-12 -right-5 z-0 text-[144px] ${config.iconColor}`}
        />
      )}

      {/* Badge Status (Tampil di mode Card) */}
      {!isList && (
        <span className="relative z-10">
          <StatusUni className={config.statusClass}>{config.label}</StatusUni>
        </span>
      )}

      <div className={!isList ? 'relative z-10 w-full h-full flex justify-between items-end' : 'flex w-full items-center gap-4'}>
        {/* Dot Indicator (Tampil di mode List) */}
        {isList && <span className={`size-5 shrink-0 rounded-lg border-[1.2px] ${config.dotBg}`} />}

        {/* Info Ujian Dinamis */}
        <span className={`flex flex-col ${isList ? 'min-w-0 flex-1 gap-1' : ''}`}>
          <h3 className="text-lg/[120%] font-medium">{examData.mapel || examData.judul}</h3>
          <p className="text-sm/[90%] text-th-grey">{examMeta}</p>
        </span>

        {isList && (
          <p className="hidden flex-1 text-center text-sm text-th-offgrey md:block absolute left-1/2 -translate-x-1/2">
            {examLabel}
          </p>
        )}

        {/* Tombol Action Mode Card */}
        {!isList && config.showBtnInCard && (
          <ButtonUni className={`shrink-0 ${config.btnClass} ${actionClassName}`} onClick={handleClick} disabled={actionDisabled}>
            {actionLabel ?? config.btnText}
          </ButtonUni>
        )}
      </div>

      {/* Tombol Action Mode List */}
      {isList && (
        <span className="flex shrink-0 items-center gap-2">
          {extraAction}
          <ButtonUni className={`shrink-0 ${config.btnClass} ${actionClassName}`} onClick={handleClick} disabled={actionDisabled}>
            {actionLabel ?? config.btnText}
          </ButtonUni>
        </span>
      )}
    </CardUni>
  )
}
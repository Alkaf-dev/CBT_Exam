import { useEffect, useRef, useState } from 'react'
import { StatusUni } from './atom/Status'
import { OptionSelectionDot } from './atom/OptionSelectionDot'
import { twMerge } from 'tailwind-merge'

const DEFAULT_AVATAR = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%23e5e7eb'/%3E%3Ccircle cx='32' cy='24' r='12' fill='%239ca3af'/%3E%3Cellipse cx='32' cy='56' rx='20' ry='14' fill='%239ca3af'/%3E%3C/svg%3E"

function SiswaListItem({
  siswa,
  onActivate,
  onRecap,
  onViolations,
  onDelete,
  className,
  mode = 'overview',
  mapelNilai = [],
  showSelection = false,
  isSelected = false,
  onSelect,
}) {

  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)
  const nama = typeof siswa.nama === 'object' ? siswa.nama.lengkap : siswa.nama

  useEffect(() => {
    if (!menuOpen) return undefined

    const handlePointerDown = (event) => {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false)
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  const menuActions = [
    ...(siswa.status === 'Suspended'
      ? [{ label: 'Aktifkan lagi', icon: 'fi-rr-unlock', action: onActivate, highlight: true }]
      : []),
    { label: 'Lihat Rekap Santri', icon: 'fi-rr-chart-simple', action: onRecap },
    { label: 'Riwayat Pelanggaran', icon: 'fi-rr-triangle-warning', action: onViolations },
    { label: 'Delete User', icon: 'fi-rr-trash', action: onDelete },
  ].filter((item) => item.action) // aksi tanpa handler (tidak diizinkan untuk role ini) disembunyikan

  const statusClass = {
    Aktif: 'border-th-green-dark bg-th-green text-th-green-darker',
    'Sedang Ujian': 'border-th-blue-dark bg-th-blue text-th-blue-darker',
    Suspended: 'border-th-rose-dark bg-th-rose text-th-rose-darker',
    'Tidak aktif': 'border-th-offgrey bg-th-offgrey text-th-grey',
  }[siswa.status]

  if (mode === 'nilai') {
    const gridTemplateColumns = showSelection
      ? `32px 220px repeat(${Math.max(mapelNilai.length, 1)}, 68px)`
      : `220px repeat(${Math.max(mapelNilai.length, 1)}, 68px)`

    return (
      <article
        style={{ gridTemplateColumns }}
        className={twMerge(
          'grid w-max min-w-full items-center gap-2 border-t-[1.2px] border-line bg-primary px-4 py-3 text-sm',
          className
        )}
      >
        {showSelection && (
          <OptionSelectionDot
            as="button"
            type="button"
            isSelected={isSelected}
            aria-label={`${isSelected ? 'Batalkan pilihan' : 'Pilih'} ${nama}`}
            aria-pressed={isSelected}
            onClick={() => onSelect?.(siswa.id || siswa.nis)}
            className="cursor-pointer"
          />
        )}
        <div className="min-w-0 space-y-1">
          <h2 className="truncate font-medium">{nama}</h2>
          <p className="text-th-grey">Kelas {siswa.kelas}</p>
        </div>
        {mapelNilai.map((mapel) => {
          const nilai = siswa.nilai?.[mapel]
          return (
            <span
              key={mapel}
              className={`text-center ${
                nilai == null ? 'text-th-grey' : 'text-ink'
              }`}
            >
              {nilai ?? '-'}
            </span>
          )
        })}
      </article>
    )
  }

  return (
    <article
      className={twMerge(`grid min-w-[680px] grid-cols-[minmax(260px,2fr)_120px_120px_200px] items-center gap-4 border-t-[1.2px] border-line p-3 ${
        siswa.status === 'Suspended' ? 'bg-th-rose/20' : 'bg-primary'
      }`, className)}
    >
      <div className="flex min-w-0 items-center gap-4">
        <img src={siswa.avatar || DEFAULT_AVATAR} alt="" onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = DEFAULT_AVATAR }} className="size-10 shrink-0 rounded-xl object-cover" />
        <div className="min-w-0 text-sm space-y-1">
          <h2 className="truncate font-medium">{nama}</h2>
          <p className="truncate text-th-grey" title={siswa.email}>Kelas {siswa.kelas} · {siswa.email}</p>
        </div>
      </div>
      <p className="truncate text-sm text-th-grey">{siswa.nis || '-'}</p>
      <StatusUni className={`w-fit px-3 py-1 text-[10px] ${statusClass}`}>
        {siswa.status}
      </StatusUni>
      <div className="relative flex items-center gap-2 justify-self-end" ref={menuRef}>
        {siswa.status === 'Suspended' && onActivate && (
          <button
            type="button"
            onClick={() => onActivate(siswa)}
            className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-th-green-dark bg-th-green/40 px-3 text-xs font-semibold text-ink hover:brightness-95"
          >
            <i className="fi fi-rr-unlock text-[11px]" aria-hidden="true" />
            Aktifkan lagi
          </button>
        )}
        <button
          type="button"
          aria-label={`Opsi untuk ${nama}`}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
          className={`flex size-8 items-center justify-center rounded-lg border ${
            siswa.status === 'Suspended'
              ? 'border-th-rose-dark text-th-rose-darker'
              : 'border-line text-th-grey'
          }`}
        >
          <i className="fi fi-rr-menu-dots-vertical text-xs/[70%]" aria-hidden="true" />
        </button>
        {menuOpen && (
          <div
            role="menu"
            className="absolute right-0 top-full z-30 mt-2 w-60 overflow-hidden rounded-xl border border-line bg-primary shadow-xl"
          >
            {menuActions.map((item, index) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  item.action(siswa)
                }}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-th-grey ${
                  index > 0 ? 'border-t border-line' : ''
                } ${
                  item.highlight
                    ? 'bg-th-rose/20 text-th-rose-darker hover:bg-th-rose/30'
                    : 'hover:bg-page'
                }`}
              >
                <i className={`fi ${item.icon} text-base/[70%]`} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </article>
  )
}

export default SiswaListItem

import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ButtonUni } from '../components/atom/Button'

// Halaman ini bisa tampil masih dalam layar penuh; keluar hanya saat santri menekan tombol
const exitFullscreen = () => {
  if (document.fullscreenElement && document.exitFullscreen) {
    document.exitFullscreen().catch(() => {})
  }
}

function Suspended() {
  const navigate = useNavigate()
  const [reason] = useState(() => {
    const r = sessionStorage.getItem('cbt_suspend_reason') || ''
    sessionStorage.removeItem('cbt_suspend_reason')
    return r
  })
  const handleRefresh = () => {
    exitFullscreen()
    window.location.reload()
  }

  return (
    <div className="relative min-h-screen w-full bg-page">
      <main className="flex min-h-screen items-center justify-center px-6 pb-8">
        <div className="flex flex-col items-center text-center">
          <i className="fi fi-rr-cross text-6xl text-th-rose" aria-hidden="true" />
          <h1 className="mt-8 text-8xl font-bold font-title sm:text-6xl">
            You&apos;re suspended!
          </h1>
          <p className="mt-4 max-w-xl text-2xl font-medium text-th-gray sm:text-lg">
            Our system detects that you have violated our laws,
            <br className="hidden sm:block" />
            please contact our admin immediately!
          </p>
          {reason && (
            <p className="mt-4 max-w-xl rounded-xl border border-th-rose-dark bg-th-rose/20 px-4 py-2 text-sm text-th-rose-darker">
              Alasan: {reason}
            </p>
          )}

          <div className="mt-9 flex flex-wrap items-center justify-center gap-2">
            <ButtonUni
              onClick={handleRefresh}
              className="h-10 rounded-md px-6 text-xs font-semibold text-th-blue-darker"
            >
              Refresh ujian
            </ButtonUni>
            <button
              type="button"
              onClick={() => {
                exitFullscreen()
                navigate('/')
              }}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md bg-primary px-6 text-xs font-semibold text-th-grey"
            >
              Kembali ke Beranda
              <i className="fi fi-rr-undo-alt text-sm" aria-hidden="true" />
            </button>
          </div>
        </div>
      </main>

      <footer className="absolute bottom-6 left-0 right-0 text-center text-xs text-th-gray">
        CBT PTP ABU DZAR 2026 © | Rights are reserved.
      </footer>
    </div>
  )
}

export default Suspended

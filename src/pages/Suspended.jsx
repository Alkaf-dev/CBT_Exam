import { Link } from 'react-router'
import { ButtonUni } from '../components/atom/Button'

function Suspended() {
  const handleRefresh = () => window.location.reload()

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

          <div className="mt-9 flex flex-wrap items-center justify-center gap-2">
            <ButtonUni
              onClick={handleRefresh}
              className="h-10 rounded-md px-6 text-xs font-semibold text-th-blue-darker"
            >
              Refresh ujian
            </ButtonUni>
            <Link
              to="/"
              className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-6 text-xs font-semibold text-th-grey"
            >
              Kembali ke Beranda
              <i className="fi fi-rr-undo-alt text-sm" aria-hidden="true" />
            </Link>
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

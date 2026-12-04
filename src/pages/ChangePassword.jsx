import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ButtonUni } from '../components/atom/Button'
import { useCBTStore } from '../data/store/useCBTStore'
import { useTransitionNavigate } from '../context/TransitionContext'

const inputClass = 'h-10 w-full rounded-lg border border-line bg-primary px-4 pr-11 text-xs font-normal text-ink outline-none placeholder:text-th-offgrey focus:border-th-grey'

function PasswordField({ label, value, onChange, autoComplete, show, onToggle }) {
  return (
    <label className="relative mb-4 flex flex-col gap-2 font-medium">
      {label}
      <input
        type={show ? 'text' : 'password'}
        autoComplete={autoComplete}
        placeholder="Password"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
        className={inputClass}
      />
      <button
        type="button"
        aria-label={show ? `Sembunyikan ${label.toLowerCase()}` : `Tampilkan ${label.toLowerCase()}`}
        onClick={onToggle}
        className="absolute right-4 bottom-1.5 cursor-pointer text-th-grey"
      >
        <i className={`fi ${show ? 'fi-rr-eye' : 'fi-rr-eye-crossed'} text-base`} aria-hidden="true" />
      </button>
    </label>
  )
}

function ChangePassword() {
  const [show, setShow] = useState({ old: false, new: false, confirm: false })
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [saving, setSaving] = useState(false)

  const userData = useCBTStore((state) => state.userData)
  const isAuthenticated = useCBTStore((state) => state.isAuthenticated)
  const isAuthChecking = useCBTStore((state) => state.isAuthChecking)
  const checkAuth = useCBTStore((state) => state.checkAuth)
  const changePassword = useCBTStore((state) => state.changePassword)
  const logout = useCBTStore((state) => state.logout)
  const transitionNavigate = useTransitionNavigate()

  const forced = Boolean(userData?.mustChangePassword)

  useEffect(() => {
    if (!isAuthenticated) checkAuth()
  }, [isAuthenticated, checkAuth])

  const homeFor = (role) => (['super_admin', 'guru'].includes(role) ? '/admin' : '/')

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (saving) return
    if (newPassword.length < 6) {
      setFeedback({ success: false, message: 'Password baru minimal 6 karakter.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ success: false, message: 'Konfirmasi password tidak sama.' })
      return
    }

    setSaving(true)
    const result = await changePassword(oldPassword, newPassword)
    setSaving(false)
    setFeedback(result)

    if (result.success) {
      setOldPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setTimeout(() => transitionNavigate(homeFor(result.role)), 1200)
    }
  }

  const handleLogout = async () => {
    await logout()
    transitionNavigate('/auth')
  }

  if (!isAuthChecking && !isAuthenticated) {
    return (
      <main className="flex min-h-screen w-full flex-col items-center justify-center gap-4 bg-primary px-4 text-center">
        <p className="text-th-grey">Silakan login terlebih dahulu untuk mengganti password.</p>
        <p className="text-sm text-th-grey">
          Lupa password? <Link to="/lupa-password" className="underline">Minta reset ke admin</Link>
        </p>
        <Link to="/auth" className="rounded-2xl bg-th-grey px-6 py-3 text-sm font-medium text-primary">Ke halaman login</Link>
      </main>
    )
  }

  return (
    <main className="relative flex min-h-screen w-full items-center justify-center bg-primary px-4">
      <form className="w-95" onSubmit={handleSubmit}>
        <p className="text-center text-th-grey">{forced ? 'Keamanan akun' : 'Masukkan password baru'}</p>
        <h1 className="mb-6 text-center text-4xl font-semibold">Ganti Password</h1>

        {forced && (
          <p role="status" className="mb-6 rounded-xl border border-th-yellow bg-th-yellow/30 px-4 py-3 text-xs text-ink">
            Password Anda masih sementara atau terlalu lemah. Ganti dulu dengan password baru (minimal 6 karakter)
            sebelum melanjutkan.
          </p>
        )}

        <PasswordField label="Password lama" value={oldPassword} onChange={setOldPassword} autoComplete="current-password" show={show.old} onToggle={() => setShow({ ...show, old: !show.old })} />
        <PasswordField label="Password baru" value={newPassword} onChange={setNewPassword} autoComplete="new-password" show={show.new} onToggle={() => setShow({ ...show, new: !show.new })} />
        <PasswordField label="Ulangi password baru" value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" show={show.confirm} onToggle={() => setShow({ ...show, confirm: !show.confirm })} />

        {feedback && (
          <p
            role={feedback.success ? 'status' : 'alert'}
            className={`mb-4 text-center text-xs ${feedback.success ? 'text-th-blue-darker' : 'text-th-rose-darker'}`}
          >
            {feedback.message}
          </p>
        )}

        <span className="mt-6 flex justify-center gap-1">
          {forced ? (
            <button type="button" onClick={handleLogout} className="flex h-12 w-32 cursor-pointer items-center justify-center rounded-2xl border border-line bg-primary font-medium text-th-grey">
              Logout
            </button>
          ) : (
            <Link to={homeFor(userData?.role)} className="flex h-12 w-32 items-center justify-center rounded-2xl border border-line bg-primary font-medium text-th-grey">
              Batal
            </Link>
          )}
          <ButtonUni type="submit" disabled={saving} className="h-12 w-50 rounded-2xl bg-th-grey text-primary">
            {saving ? 'Menyimpan...' : 'Ubah Password'}
          </ButtonUni>
        </span>
      </form>

      <footer className="absolute bottom-6 w-full text-center text-xs font-light text-th-grey">
        CBT PTP ABU DZAR 2026 © | Rights are reserved.
      </footer>
    </main>
  )
}

export default ChangePassword

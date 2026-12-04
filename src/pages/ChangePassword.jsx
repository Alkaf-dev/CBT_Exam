import { useState } from 'react'
import { Link } from 'react-router'
import { ButtonUni } from '../components/atom/Button'
import { useCBTStore } from '../data/store/useCBTStore'

function ChangePassword() {
  const [showOldPassword, setShowOldPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [feedback, setFeedback] = useState(null)
  const changePassword = useCBTStore((state) => state.changePassword)

  const handleSubmit = (event) => {
    event.preventDefault()
    const result = changePassword(oldPassword, newPassword)
    setFeedback(result)

    if (result.success) {
      setOldPassword('')
      setNewPassword('')
    }
  }

  return (
    <main className="relative flex min-h-screen w-full items-center justify-center bg-primary">
      <form className="w-95" onSubmit={handleSubmit}>
        <p className="text-center text-th-grey">Input new password</p>
        <h1 className="mb-10 text-center text-4xl font-semibold">Change Password</h1>

        <label className="relative mb-4 flex flex-col gap-2 font-medium">
          Old Password
          <input
            type={showOldPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Password"
            value={oldPassword}
            onChange={(event) => setOldPassword(event.target.value)}
            required
            className="h-10 w-full rounded-lg border border-line bg-primary px-4 pr-11 text-xs font-normal text-ink outline-none placeholder:text-th-offgrey focus:border-th-grey"
          />
          <button
            type="button"
            aria-label={showOldPassword ? 'Hide old password' : 'Show old password'}
            onClick={() => setShowOldPassword((show) => !show)}
            className="absolute right-4 bottom-1.5 cursor-pointer text-th-grey"
          >
            <i className={`fi ${showOldPassword ? 'fi-rr-eye' : 'fi-rr-eye-crossed'} text-base`} aria-hidden="true" />
          </button>
        </label>

        <label className="relative mb-10 flex flex-col gap-2 font-medium">
          New Password
          <input
            type={showNewPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
            className="h-10 w-full rounded-lg border border-line bg-primary px-4 pr-11 text-xs font-normal text-ink outline-none placeholder:text-th-offgrey focus:border-th-grey"
          />
          <button
            type="button"
            aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
            onClick={() => setShowNewPassword((show) => !show)}
            className="absolute right-4 bottom-1.5 cursor-pointer text-th-grey"
          >
            <i className={`fi ${showNewPassword ? 'fi-rr-eye' : 'fi-rr-eye-crossed'} text-base`} aria-hidden="true" />
          </button>
        </label>

        {feedback && (
          <p
            role={feedback.success ? 'status' : 'alert'}
            className={`-mt-6 mb-4 text-center text-xs ${feedback.success ? 'text-th-blue-darker' : 'text-th-rose-darker'}`}
          >
            {feedback.message}
          </p>
        )}

        <span className="flex justify-center gap-1">
          <Link to="/" className="flex h-12 w-32 items-center justify-center rounded-2xl border border-line bg-primary font-medium text-th-grey">
            Batal
          </Link>
          <ButtonUni type="submit" className="h-12 w-50 rounded-2xl bg-th-grey text-primary">
            Ubah Password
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

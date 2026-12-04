import { useState } from 'react'
import { Link } from 'react-router'
import { ButtonUni } from '../components/atom/Button'
import { useCBTStore } from '../data/store/useCBTStore'
import { useTransitionNavigate } from '../context/TransitionContext'

function Auth() {
  const [showPassword, setShowPassword] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const login = useCBTStore((state) => state.login)
  const transitionNavigate = useTransitionNavigate()

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (loading) return

    setLoading(true)
    setError('')
    const result = await login(email, password)
    setLoading(false)

    if (!result.success) {
      if (result.suspended) {
        transitionNavigate('/suspended')
        return
      }
      setError(result.message)
      return
    }

    if (result.mustChangePassword) {
      transitionNavigate('/change-password')
      return
    }
    const isAdminOrGuru = ['super_admin', 'guru'].includes(result.role)
    transitionNavigate(isAdminOrGuru ? '/admin' : '/')
  }

  return (
    <main className="relative flex min-h-screen w-full items-center justify-center bg-primary">
      <form className="w-95" onSubmit={handleSubmit}>
        <p className="text-center text-th-grey">Login to continue</p>
        <h1 className="mb-10 text-center text-4xl font-semibold">Welcome back!</h1>

        <label className="mb-4 flex flex-col gap-2 font-medium">
          Email / Username
          <input
            type="text"
            autoComplete="username"
            placeholder="admin@abudzar.sch.id atau username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            className="h-10 w-full rounded-lg border border-line bg-primary px-4 text-xs font-normal text-ink outline-none placeholder:text-th-offgrey focus:border-th-grey"
          />
        </label>

        <label className="relative mb-10 flex flex-col gap-2 font-medium">
          <span className="flex items-center justify-between">
            Password
            <Link to="/lupa-password" className="text-th-grey underline">
              Lupa password?
            </Link>
          </span>
          <input
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            className="h-10 w-full rounded-lg border border-line bg-primary px-4 pr-11 text-xs font-normal text-ink outline-none placeholder:text-th-offgrey focus:border-th-grey"
          />
          <button
            type="button"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            onClick={() => setShowPassword((show) => !show)}
            className="absolute right-4 bottom-1.5 cursor-pointer text-th-grey"
          >
            <i className={`fi ${showPassword ? 'fi-rr-eye' : 'fi-rr-eye-crossed'} text-base`} aria-hidden="true" />
          </button>
        </label>

        {error && <p role="alert" className="-mt-6 mb-4 text-center text-xs text-th-rose-darker">{error}</p>}

        <ButtonUni type="submit" disabled={loading} className="mx-auto h-12 w-83 rounded-2xl bg-th-grey text-primary">
          {loading ? 'Signing in...' : 'Sign in with Email'}
        </ButtonUni>
      </form>

      <footer className="absolute bottom-6 w-full text-center text-xs font-light text-th-grey">
        CBT PTP ABU DZAR 2026 © | Rights are reserved.
      </footer>
    </main>
  )
}

export default Auth

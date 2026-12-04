import { useState } from 'react'
import { Link } from 'react-router'
import { ButtonUni } from '../components/atom/Button'
import { apiRequest } from '../api/client'

function ForgotPassword() {
  const [identifier, setIdentifier] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [sending, setSending] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (sending) return
    setSending(true)
    try {
      const res = await apiRequest('/auth/forgot_password.php', { method: 'POST', body: { identifier } })
      setFeedback({ success: true, message: res.message })
      setIdentifier('')
    } catch (err) {
      setFeedback({ success: false, message: err.message || 'Gagal mengirim permintaan.' })
    } finally {
      setSending(false)
    }
  }

  return (
    <main className="relative flex min-h-screen w-full items-center justify-center bg-primary px-4">
      <form className="w-95" onSubmit={handleSubmit}>
        <p className="text-center text-th-grey">Lupa password</p>
        <h1 className="mb-4 text-center text-4xl font-semibold">Minta Reset</h1>
        <p className="mb-8 text-center text-xs text-th-grey">
          Masukkan email atau username Anda. Permintaan akan diteruskan ke admin, lalu admin akan memberi
          password sementara. Setelah login, Anda akan diminta membuat password baru.
        </p>

        <label className="mb-6 flex flex-col gap-2 font-medium">
          Email / Username
          <input
            type="text"
            autoComplete="username"
            placeholder="email atau username"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            required
            className="h-10 w-full rounded-lg border border-line bg-primary px-4 text-xs font-normal text-ink outline-none placeholder:text-th-offgrey focus:border-th-grey"
          />
        </label>

        {feedback && (
          <p role={feedback.success ? 'status' : 'alert'} className={`mb-4 text-center text-xs ${feedback.success ? 'text-th-blue-darker' : 'text-th-rose-darker'}`}>
            {feedback.message}
          </p>
        )}

        <span className="flex justify-center gap-1">
          <Link to="/auth" className="flex h-12 w-32 items-center justify-center rounded-2xl border border-line bg-primary font-medium text-th-grey">
            Kembali
          </Link>
          <ButtonUni type="submit" disabled={sending} className="h-12 w-50 rounded-2xl bg-th-grey text-primary">
            {sending ? 'Mengirim...' : 'Kirim Permintaan'}
          </ButtonUni>
        </span>
      </form>

      <footer className="absolute bottom-6 w-full text-center text-xs font-light text-th-grey">
        CBT PTP ABU DZAR 2026 © | Rights are reserved.
      </footer>
    </main>
  )
}

export default ForgotPassword

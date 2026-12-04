import { createContext, useContext, useState, useEffect } from 'react'
import { Outlet, useNavigate, useLocation } from 'react-router'
import { motion } from 'framer-motion'

const TransitionContext = createContext(() => {})
// eslint-disable-next-line react-refresh/only-export-components
export const useTransitionNavigate = () => useContext(TransitionContext)

const DURATION = 800 // ms — sinkron dengan fade overlay

// Route standalone (fullscreen, di luar Theme) → butuh overlay penuh
const isStandalone = (path) => path.startsWith('/ujian') || path.startsWith('/hasil')

function TransitionGate({ children }) {
  const navigate = useNavigate()
  const location = useLocation()

  const [overlayState, setOverlayState] = useState(null)
  const [targetPath, setTargetPath] = useState(null)

  const transitionNavigate = (path) => {
    if (overlayState) return // sedang transisi, abaikan klik

    // Antar halaman dalam Theme → navigate biasa (fade outlet ditangani Theme)
    if (!isStandalone(path) && !isStandalone(location.pathname)) {
      navigate(path)
      return
    }

    // Ke/dari standalone → overlay penuh (karakter countdown)
    setTargetPath(path)
    setOverlayState('cover')
  }

  // Cover → navigate (swap instan di bawah overlay solid) → reveal
  useEffect(() => {
    if (overlayState !== 'cover') return
    const t = setTimeout(() => {
      navigate(targetPath)
      setOverlayState('reveal')
    }, DURATION)
    return () => clearTimeout(t)
  }, [overlayState, targetPath, navigate])

  return (
    <TransitionContext.Provider value={transitionNavigate}>
      {children ?? <Outlet />}

      {overlayState && (
        <motion.div
          className="fixed inset-0 z-60 bg-primary"
          initial={{ opacity: 0 }}
          animate={{ opacity: overlayState === 'reveal' ? 0 : 1 }}
          transition={{ duration: DURATION / 1000, ease: 'easeInOut' }}
          onAnimationComplete={() => {
            if (overlayState === 'reveal') setOverlayState(null)
          }}
        />
      )}
    </TransitionContext.Provider>
  )
}

export { TransitionGate }
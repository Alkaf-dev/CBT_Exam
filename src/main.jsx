import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import './index.css'
import { router } from './router_N.jsx'
import { startGlobalSecurityShield } from './utils/antiCheat'
import { useCBTStore } from './data/store/useCBTStore'

// Pemblokir ekstensi browser hanya untuk santri. Guru, Admin, dan Super Admin boleh memakai
// ekstensi (pengelola password, Google Translate, dll). Ujian santri tetap diawasi penuh di ExamSession.
let stopShield = null
const syncShield = (role) => {
  if (role === 'santri' && !stopShield) {
    stopShield = startGlobalSecurityShield()
  } else if (role !== 'santri' && stopShield) {
    stopShield()
    stopShield = null
  }
}
syncShield(useCBTStore.getState().userData?.role)
useCBTStore.subscribe((state) => syncShield(state.userData?.role))

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RouterProvider router={router}/>
  </StrictMode>,
)

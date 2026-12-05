import { useEffect, useRef, useState } from 'react'
import { Link, useOutlet, useLocation } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { NavigationList } from '../components/atom/SideBarButton'
import { useCBTStore } from '../data/store/useCBTStore'
import EditIcon from '../assets/edit-outlined-fancy-custom-icon.svg'
import { useTransitionNavigate } from '../context/TransitionContext'
import { apiRequest } from '../api/client'
import { ROLE_LABEL, homeForRole } from '../data/roles'

const studentNavigationLinks = [
  { title: 'Dashboard', icon: 'fi-rr-house-blank', activeIcon: 'fi-sr-house-blank', to: '/' },
  { title: 'Semua Ujian', icon: 'fi-rr-clipboard', activeIcon: 'fi-sr-clipboard', to: 'semua-ujian' },
  { title: 'Rekap Nilai', icon: 'fi-rr-chart-simple', activeIcon: 'fi-sr-chart-simple', to: 'rekap-ujian' },
  // { title: 'Hasil Ujian', icon: 'fi-rr-stats', to: 'hasil-ujian' },
]

export function ThemeLayout({ navLinks = studentNavigationLinks }) {
  const location = useLocation()
  const element = useOutlet()

  // Mapping data userData dari Zustand store
  const userData = useCBTStore((state) => state.userData)
  const setUserData = useCBTStore((state) => state.setUserData)
  const logout = useCBTStore((state) => state.logout)
  const switchRole = useCBTStore((state) => state.switchRole)
  const [switchingRole, setSwitchingRole] = useState(false)
  const transitionNavigate = useTransitionNavigate()
  const avatarInputRef = useRef(null)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  const handleAvatarChange = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    setUploadingAvatar(true)
    try {
      const formData = new FormData()
      formData.append('avatar', file)
      const res = await apiRequest('/users/upload_avatar.php', {
        method: 'POST',
        body: formData,
      })
      if (userData && res.data?.avatar) {
        setUserData({ ...userData, avatar: res.data.avatar })
      }
    } catch (err) {
      alert(err.message || 'Gagal mengganti foto profil.')
    } finally {
      setUploadingAvatar(false)
      event.target.value = ''
    }
  }

  // Fallback data jika store belum terisi/masih null
  const namaUser = typeof userData?.nama === 'object'
    ? (userData?.nama?.lengkap || userData?.nama?.panggilan)
    : (userData?.nama || 'Muhammad Akram Almairasasd')

  const roleLabel = userData?.role !== 'santri' ? ROLE_LABEL[userData?.role] : null
  const userRoles = userData?.roles || []

  const handleSwitchRole = async (role) => {
    if (role === userData?.role || switchingRole) return
    setSwitchingRole(true)
    const result = await switchRole(role)
    setSwitchingRole(false)
    if (!result.success) {
      alert(result.message)
      return
    }
    setOpenProfilePopup(false)
    transitionNavigate(homeForRole(result.role))
  }
  const kelasUser = roleLabel
    || (userData?.kelas
      ? (userData.kelas.toString().startsWith('Kelas') ? userData.kelas : `Kelas ${userData.kelas}`)
      : 'Santri')

  const avatarUser = userData?.avatar || 'https://placehold.co/32x32'
  const [openSidebar, setOpenSidebar] = useState(true)
  const [openProfilePopup, setOpenProfilePopup] = useState(false)
  const profileMenuRef = useRef(null)
  const resizeStartX = useRef(null)

  const handleSignOut = () => {
    logout()
    setOpenProfilePopup(false)
    transitionNavigate('/auth')
  }

  useEffect(() => {
    if (!openProfilePopup) return

    const handlePointerDown = (event) => {
      if (!profileMenuRef.current?.contains(event.target)) {
        setOpenProfilePopup(false)
      }
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setOpenProfilePopup(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [openProfilePopup])

  return (
    <div className="flex w-full min-h-screen">
      <div className="relative py-4 mr-4 h-full shrink-0">
        <aside className={`flex flex-col gap-2 ${openSidebar ? 'w-64' : 'w-19'} h-full transition-[width] duration-300`}>
          {/* Header Profil User */}
          <div ref={profileMenuRef} className="relative z-30">
            <button
              type="button"
              aria-expanded={openProfilePopup}
              aria-controls="profile-popup"
              onClick={() => setOpenProfilePopup((open) => !open)}
              className={`bg-primary rounded-r-2xl py-3 flex cursor-pointer items-center w-full text-left ${openSidebar ? 'px-6 gap-4' : 'px-4 justify-end'}`}
            >
              <img
                src={avatarUser}
                alt=""
                className="rounded-full border-2 aspect-square shrink-0 size-8 object-cover border-th-blue"
              />
              {openSidebar && (
                <span className="flex flex-col flex-1 min-w-0">
                  <span className="text-sm font-medium truncate" title={namaUser}>
                    {namaUser}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-th-grey whitespace-nowrap overflow-hidden">
                    {kelasUser}
                    {userRoles.length > 1 && (
                      <span className="ml-1 inline-flex items-center gap-1 rounded-full border border-line px-1.5 text-[10px] text-th-grey">
                        <i className="fi fi-rr-exchange text-[9px]" aria-hidden="true" />ganti role
                      </span>
                    )}
                  </span>
                </span>
              )}
            </button>

            {openProfilePopup && (
              <div
                id="profile-popup"
                role="dialog"
                aria-label="Profil pengguna"
                className="absolute left-4 top-full mt-2 overflow-y-auto rounded-2xl bg-primary shadow-[0_20px_50px_rgba(0,0,0,0.16)] w-xs"
              >
                <div className="p-6 flex flex-col gap-8">
                  <div className="relative w-fit">
                    <img
                      src={avatarUser}
                      alt={namaUser}
                      className={`size-22 rounded-xl object-cover ${uploadingAvatar ? 'opacity-50' : ''}`}
                    />
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={handleAvatarChange}
                    />
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      aria-label="Ubah foto profil"
                      title="Ubah foto profil"
                      onClick={() => avatarInputRef.current?.click()}
                      className="absolute -bottom-1 -right-1 cursor-pointer text-th-blue transition-transform hover:scale-110"
                    >
                      <img src={EditIcon} alt="" />
                    </button>
                  </div>

                  <div>
                    <p className="text-xs text-th-grey">
                      {userData?.nis && <span className="font-semibold">{userData.nis}</span>}
                      {userData?.nis && <span> • </span>}
                      <span>{kelasUser}</span>
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-lg font-medium leading-5">{namaUser}</p>
                      <span className="size-3 shrink-0 rounded-full border border-th-blue-dark bg-th-blue" aria-label="Akun aktif" />
                    </div>
                    <p className="mt-1 break-all text-sm text-th-grey">{userData?.email}</p>
                  </div>
                </div>

                {userRoles.length > 1 && (
                  <div className="border-t border-th-offgrey px-6 py-4">
                    <p className="mb-2 text-xs text-th-grey">Masuk sebagai</p>
                    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Pilih role aktif">
                      {userRoles.map((role) => {
                        const active = role === userData?.role
                        return (
                          <button
                            key={role}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            disabled={switchingRole}
                            onClick={() => handleSwitchRole(role)}
                            className={`cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors disabled:cursor-wait ${active ? 'border-th-blue-dark bg-th-blue/30 font-medium text-ink' : 'border-line text-th-grey hover:bg-page'}`}
                          >
                            {active && <i className="fi fi-rr-check mr-1 text-[10px]" aria-hidden="true" />}
                            {ROLE_LABEL[role]}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <Link to="/change-password" className="cursor-pointer w-full flex items-center gap-4 px-6 py-4 text-xs text-th-grey border-t border-th-offgrey">
                    <i className="fi fi-rr-settings text-base" aria-hidden="true" />
                    <span>Ubah Password</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="cursor-pointer w-full flex items-center gap-4 px-6 py-4 text-xs text-th-grey border-t border-th-offgrey"
                  >
                    <i className="fi fi-rr-leave text-base" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <nav className="bg-primary rounded-r-2xl h-full flex flex-col justify-between overflow-hidden">
            <ul className={`py-3 flex flex-col gap-2 w-full pl-4 pr-3`}>
              {navLinks.map((nav, idx) => (
                <li key={idx}>
                  <NavigationList
                    to={nav.to}
                    end={nav.end}
                    className={openSidebar ? '' : 'justify-center px-0'}
                  >
                    {({ isActive }) => (
                      <>
                        <p className={`overflow-hidden whitespace-nowrap ${openSidebar ? '' : 'sr-only'}`}>{nav.title}</p>
                        <span className="relative flex items-center gap-2">
                          {nav.badge && openSidebar && (
                            <span
                              title={`${nav.badge.value} ${nav.badge.label}`}
                              className={`min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-5 ${nav.badge.tone === 'info' ? 'bg-th-blue text-ink' : 'bg-th-rose-dark text-white'}`}
                            >
                              {nav.badge.value > 99 ? '99+' : nav.badge.value}
                              <span className="sr-only"> {nav.badge.label}</span>
                            </span>
                          )}
                          <i className={`fi ${isActive ? nav.activeIcon : nav.icon} text-base`} />
                          {nav.badge && !openSidebar && (
                            <span className={`absolute -right-1.5 -top-1 size-2.5 rounded-full ${nav.badge.tone === 'info' ? 'bg-th-blue-dark' : 'bg-th-rose-dark'}`} aria-label={`${nav.badge.value} ${nav.badge.label}`} />
                          )}
                        </span>
                      </>
                    )}
                  </NavigationList>
                </li>
              ))}
            </ul>

            <ul className="flex flex-col">
              <li className="pl-8 pr-7 py-3 flex gap-4 w-full h-16 items-center justify-between cursor-pointer text-th-grey border-t-[1.2px] border-page">
                About <i className="fi fi-rr-info"></i>
              </li>
            </ul>
          </nav>
        </aside>
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize sidebar"
          aria-valuemin={64}
          aria-valuemax={256}
          aria-valuenow={openSidebar ? 256 : 64}
          tabIndex={0}
          className="absolute -right-2 top-4 bottom-4 z-10 flex w-4 cursor-col-resize items-center justify-center touch-none"
          onPointerDown={(event) => {
            resizeStartX.current = event.clientX
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerUp={(event) => {
            if (resizeStartX.current === null) return

            const movement = event.clientX - resizeStartX.current
            resizeStartX.current = null
            if (movement < -8) setOpenSidebar(false)
            if (movement > 8) setOpenSidebar(true)
          }}
          onPointerCancel={() => {
            resizeStartX.current = null
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowLeft') setOpenSidebar(false)
            if (event.key === 'ArrowRight') setOpenSidebar(true)
          }}
        />
      </div>

      {/* Main Content Area */}
      <main className="w-full mx-auto flex flex-col h-full overflow-y-auto justify-between">
        <div className="relative w-full flex flex-col py-8">
          {/* Crossfade: lama & baru overlap, tanpa gap */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.3, ease: 'easeInOut' } }}
              exit={{ opacity: 0, transition: { duration: 0.3, ease: 'easeInOut' } }}
              className="flex flex-col gap-13 w-[90%] mx-auto"
            >
              {element}
            </motion.div>
          </AnimatePresence>
        </div>
        <footer className="w-[90%] mx-auto flex py-8">
          <p className="text-sm text-th-grey font-light">
            CBT PTP ABU DZAR 2026 © | Rights are reserved.
          </p>
        </footer>
      </main>
    </div>
  )
}

function Theme() {
  return <ThemeLayout />
}

export default Theme
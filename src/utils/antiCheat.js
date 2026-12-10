let _0x1a0 = !1
let _0x1a1 = !0
let _0x1a2 = []

export function triggerWhiteScreenLockout() {
  if (!_0x1a1 || _0x1a0) return
  _0x1a0 = !0

  try {
    if (document['\x66\x75\x6c\x6c\x73\x63\x72\x65\x65\x6e\x45\x6c\x65\x6d\x65\x6e\x74'] && document['\x65\x78\x69\x74\x46\x75\x6c\x6c\x73\x63\x72\x65\x65\x6e']) {
      document['\x65\x78\x69\x74\x46\x75\x6c\x6c\x73\x63\x72\x65\x65\x6e']().catch(() => {})
    }
  } catch { /* ignore */ }

  // Tampilkan pesan yang jelas (bukan layar putih kosong)
  document.documentElement.innerHTML =
    '<head><title>Ujian diblokir</title><style>*{margin:0;padding:0;box-sizing:border-box}' +
    'body{font-family:system-ui,sans-serif;background:#fff;color:#222;display:flex;align-items:center;' +
    'justify-content:center;min-height:100vh;padding:24px;user-select:none}' +
    '.box{max-width:480px;text-align:center;line-height:1.6}h1{font-size:20px;margin-bottom:12px}' +
    'p{font-size:14px;color:#555;margin-bottom:8px}</style></head>' +
    '<body><div class="box"><h1>Halaman diblokir oleh sistem keamanan ujian</h1>' +
    '<p>Terdeteksi ekstensi browser atau program yang mengubah halaman ini ' +
    '(misalnya Grammarly, Google Translate, pengelola password, atau pemblokir iklan).</p>' +
    '<p>Matikan ekstensi tersebut atau buka aplikasi lewat jendela Incognito, lalu muat ulang halaman.</p>' +
    '</div></body>'

  const _0x1a3 = window['\x73\x65\x74\x54\x69\x6d\x65\x6f\x75\x74'](() => {}, 0)
  for (let _0x1a4 = 0; _0x1a4 <= _0x1a3; _0x1a4++) {
    window['\x63\x6c\x65\x61\x72\x54\x69\x6d\x65\x6f\x75\x74'](_0x1a4)
    window['\x63\x6c\x65\x61\x72\x49\x6e\x74\x65\x72\x76\x61\x6c'](_0x1a4)
  }
}

export function detectTampering() {
  const _0x1a5 = []
  const _0x1a6 = /\[native code\]/

  const _0x1a7 = [
    ['\x61\x64\x64\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72', EventTarget.prototype.addEventListener],
    ['\x70\x72\x65\x76\x65\x6e\x74\x44\x65\x66\x61\x75\x6c\x74', Event.prototype.preventDefault],
    ['\x72\x65\x71\x75\x65\x73\x74\x46\x75\x6c\x6c\x73\x63\x72\x65\x65\x6e', Element.prototype.requestFullscreen],
    ['\x66\x65\x74\x63\x68', window.fetch],
    ['\x78\x68\x72\x4f\x70\x65\x6e', XMLHttpRequest.prototype.open],
    ['\x64\x65\x66\x69\x6e\x65\x50\x72\x6f\x70\x65\x72\x74\x79', Object.defineProperty],
    ['\x73\x65\x74\x54\x69\x6d\x65\x6f\x75\x74', window.setTimeout],
  ]

  for (const [_0x1a8, _0x1a9] of _0x1a7) {
    try {
      if (typeof _0x1a9 === '\x66\x75\x6e\x63\x74\x69\x6f\x6e' && !_0x1a6.test(Function.prototype.toString.call(_0x1a9))) {
        _0x1a5.push(`\x54\x41\x4d\x50\x45\x52\x5f${_0x1a8.toUpperCase()}`)
      }
    } catch {
      _0x1a5.push(`\x54\x41\x4d\x50\x45\x52\x5f${_0x1a8.toUpperCase()}\x5f\x45\x52\x52`)
    }
  }

  const _0x1aa = [
    '\x68\x69\x64\x64\x65\x6e',
    '\x76\x69\x73\x69\x62\x69\x6c\x69\x74\x79\x53\x74\x61\x74\x65',
    '\x68\x61\x73\x46\x6f\x63\x75\x73',
    '\x66\x75\x6c\x6c\x73\x63\x72\x65\x65\x6e\x45\x6c\x65\x6d\x65\x6e\x74',
    '\x6f\x6e\x62\x6c\x75\x72',
    '\x6f\x6e\x76\x69\x73\x69\x62\x69\x6c\x69\x74\x79\x63\x68\x61\x6e\x67\x65',
    '\x6f\x6e\x63\x6f\x70\x79',
    '\x6f\x6e\x70\x61\x73\x74\x65',
  ]
  for (const _0x1ab of _0x1aa) {
    if (Object.getOwnPropertyDescriptor(document, _0x1ab)) {
      _0x1a5.push(`\x44\x4f\x43\x5f\x4f\x56\x45\x52\x52\x49\x44\x45\x5f${_0x1ab.toUpperCase()}`)
    }
  }

  const _0x1ac = ['\x6f\x6e\x62\x6c\x75\x72', '\x6f\x6e\x66\x6f\x63\x75\x73', '\x6f\x6e\x72\x65\x73\x69\x7a\x65', '\x6f\x6e\x6b\x65\x79\x64\x6f\x77\x6e']
  for (const _0x1ad of _0x1ac) {
    const _0x1ae = Object.getOwnPropertyDescriptor(window, _0x1ad)
    if (_0x1ae && _0x1ae.configurable === !1) {
      _0x1a5.push(`\x57\x49\x4e\x5f\x4c\x4f\x43\x4b\x5f${_0x1ad.toUpperCase()}`)
    }
  }

  const _0x1af = Object.getOwnPropertyDescriptor(Document.prototype, '\x68\x69\x64\x64\x65\x6e')?.get
  if (_0x1af && !_0x1a6.test(Function.prototype.toString.call(_0x1af))) {
    _0x1a5.push('\x50\x52\x4f\x54\x4f\x5f\x48\x49\x44\x44\x45\x4e\x5f\x54\x41\x4d\x50\x45\x52')
  }

  const _0x1b0 = document['\x67\x65\x74\x45\x6c\x65\x6d\x65\x6e\x74\x42\x79\x49\x64']('\x72\x6f\x6f\x74')
  if (document.body && _0x1b0) {
    for (const _0x1b1 of Array.from(document.body.children)) {
      if (_0x1b1 !== _0x1b0 && _0x1b1.tagName !== '\x53\x43\x52\x49\x50\x54') {
        _0x1a5.push(`\x46\x4c\x4f\x41\x54\x49\x4e\x47\x5f\x44\x4f\x4d\x5f${_0x1b1.tagName}`)
      }
    }
  }

  for (const _0x1b2 of Array.from(document.documentElement.children)) {
    if (_0x1b2 !== document.head && _0x1b2 !== document.body) {
      _0x1a5.push(`\x48\x54\x4d\x4c\x5f\x49\x4e\x4a\x45\x43\x54\x5f${_0x1b2.tagName}`)
    }
  }

  const _0x1b3 = Array.from(document['\x71\x75\x65\x72\x79\x53\x65\x6c\x65\x63\x74\x6f\x72\x41\x6c\x6c']('\x73\x74\x79\x6c\x65'))
  for (const _0x1b4 of _0x1b3) {
    const _0x1b5 = _0x1b4.textContent || ''
    if (
      _0x1b5.includes('\x75\x73\x65\x72\x2d\x73\x65\x6c\x65\x63\x74\x3a\x20\x74\x65\x78\x74\x20\x21\x69\x6d\x70\x6f\x72\x74\x61\x6e\x74') ||
      _0x1b5.includes('\x2d\x77\x65\x62\x6b\x69\x74\x2d\x75\x73\x65\x72\x2d\x73\x65\x6c\x65\x63\x74\x3a\x20\x74\x65\x78\x74\x20\x21\x69\x6d\x70\x6f\x72\x74\x61\x6e\x74')
    ) {
      _0x1a5.push('\x43\x53\x53\x5f\x46\x4f\x52\x43\x45\x5f\x53\x45\x4c\x45\x43\x54')
    }
  }

  return _0x1a5
}
export function startGlobalSecurityShield() {
  if (detectTampering().length > 0) {
    triggerWhiteScreenLockout()
    return () => {}
  }

  const _0x2a0 = new MutationObserver((_0x2a1) => {
    for (const _0x2a2 of _0x2a1) {
      for (const _0x2a3 of _0x2a2.addedNodes) {
        if (_0x2a3.nodeType !== 1) continue
        const _0x2a4 = _0x2a3
        const _0x2a5 =
          _0x2a4.parentElement === document.documentElement ||
          (_0x2a4.parentElement === document.body && _0x2a4.id !== '\x72\x6f\x6f\x74' && _0x2a4.tagName !== '\x53\x43\x52\x49\x50\x54')

        const _0x2a6 = Boolean(_0x2a4.shadowRoot)
        const _0x2a7 =
          _0x2a4.tagName === '\x53\x54\x59\x4c\x45' &&
          _0x2a4.textContent?.includes('\x75\x73\x65\x72\x2d\x73\x65\x6c\x65\x63\x74\x3a\x20\x74\x65\x78\x74\x20\x21\x69\x6d\x70\x6f\x72\x74\x61\x6e\x74')

        if (_0x2a5 || _0x2a6 || _0x2a7) {
          triggerWhiteScreenLockout()
          return
        }
      }
    }
  })

  _0x2a0.observe(document.documentElement, { childList: !0, subtree: !0 })

  const _0x2a8 = setInterval(() => {
    if (detectTampering().length > 0) {
      triggerWhiteScreenLockout()
    }
  }, 1000)

  return () => {
    _0x2a0.disconnect()
    clearInterval(_0x2a8)
  }
}

/**
 * Deteksi jendela ujian yang tidak wajar. Sengaja TIDAK memakai selisih ukuran piksel
 * (innerWidth/innerHeight vs layar) karena nilainya ikut berubah saat zoom browser
 * bukan 100% atau skala tampilan Windows, sehingga santri jujur bisa dianggap curang.
 *  - Status layar penuh dibaca dari Fullscreen API (document.fullscreenElement).
 *  - Split screen / DevTools yang menempel dideteksi dari RASIO lebar:tinggi viewport
 *    dibanding layar: zoom mengubah lebar & tinggi sama besar (rasio tetap), sedangkan
 *    panel samping/bawah atau layar terbagi mengubah rasionya.
 */
export function detectWindowAnomalies({ requireFullscreen: _0x2a9 = !1 } = {}) {
  if (!_0x1a1) return []
  const _0x2aa = []

  if (_0x2a9 && !document.fullscreenElement) {
    _0x2aa.push('NOT_FULLSCREEN: Layar tidak dalam mode layar penuh')
    return _0x2aa
  }

  const _0x2ab = window.innerWidth / Math.max(1, window.innerHeight)
  const _0x2ac = (window.screen.width || window.innerWidth) / Math.max(1, window.screen.height || window.innerHeight)
  // Layar diputar (tablet) tetap wajar: bandingkan dengan orientasi yang paling dekat
  const _0x2ad = Math.min(Math.abs(_0x2ab / _0x2ac - 1), Math.abs(_0x2ab * _0x2ac - 1))
  if (_0x2ad > 0.15) {
    _0x2aa.push(
      _0x2ab < _0x2ac
        ? 'SPLIT_SCREEN: Lebar layar ujian tidak penuh (split screen atau DevTools di samping)'
        : 'DEVTOOLS_OPEN: Tinggi layar ujian tidak penuh (DevTools atau panel lain di bawah)'
    )
  }

  return _0x2aa
}

export function startFrameDriftMonitor(_0x2ad) {
  let _0x2ae = performance.now()
  let _0x2af = 0
  let _0x2b0 = !1

  function _0x2b1(_0x2b2) {
    if (_0x2b0) return
    const _0x2b3 = _0x2b2 - _0x2ae
    _0x2ae = _0x2b2

    if (_0x2b3 > 650) {
      _0x2af++
      if (_0x2af >= 2) {
        _0x2af = 0
        _0x2ad(
          `\x42\x41\x43\x4b\x47\x52\x4f\x55\x4e\x44\x5f\x54\x48\x52\x4f\x54\x54\x4c\x45\x3a\x20\x54\x61\x62\x20\x74\x69\x64\x61\x6b\x20\x61\x6b\x74\x69\x66\x20\x73\x65\x6c\x61\x6d\x61\x20${Math.round(_0x2b3)}\x6d\x73`
        )
      }
    } else {
      _0x2af = 0
    }

    requestAnimationFrame(_0x2b1)
  }

  const _0x2b4 = requestAnimationFrame(_0x2b1)
  return () => {
    _0x2b0 = !0
    cancelAnimationFrame(_0x2b4)
  }
}
export function startShortcutBlocker(_0x3a0) {
  if (navigator.keyboard && typeof navigator.keyboard.lock === '\x66\x75\x6e\x63\x74\x69\x6f\x6e') {
    navigator.keyboard
      .lock([
        '\x45\x73\x63\x61\x70\x65',
        '\x54\x61\x62',
        '\x41\x6c\x74\x4c\x65\x66\x74',
        '\x41\x6c\x74\x52\x69\x67\x68\x74',
      ])
      .catch(() => {})
  }

  let winTimer = null
  let oskComboCompleted = false

  // Perisai screenshot: sembunyikan isi ujian sesaat (layar kosong) agar alat tangkap layar
  // (Win+Shift+S, Snipping Tool, PrintScreen) hanya merekam layar kosong.
  let shieldTimer = null
  document.documentElement.setAttribute('data-cbt-exam', '1')
  const raiseShield = (ms = 0) => {
    document.documentElement.setAttribute('data-cbt-shield', '1')
    if (shieldTimer) clearTimeout(shieldTimer)
    shieldTimer = ms > 0 ? setTimeout(lowerShield, ms) : null
  }
  const lowerShield = () => {
    if (shieldTimer) clearTimeout(shieldTimer)
    shieldTimer = null
    document.documentElement.removeAttribute('data-cbt-shield')
  }
  // Timpa clipboard agar gambar hasil PrintScreen tidak bisa di-paste ke tempat lain
  const wipeClipboard = () => {
    try {
      navigator.clipboard?.writeText?.(' ').catch(() => {})
    } catch { /* ignore */ }
  }

  const clearWinWatch = () => {
    if (winTimer) {
      clearTimeout(winTimer)
      winTimer = null
    }
  }

  const _0x3a1 = (_0x3a2) => {
    const _0x3a3 = (_0x3a2.key || '').toLowerCase()
    const _0x3a4 = _0x3a2.code || ''
    const _0x3a5 = _0x3a2.ctrlKey || _0x3a2.metaKey
    const _0x3a6 = _0x3a2.altKey

    // Blokir keras tombol pintasan Calculator / App Launcher bawaan laptop
    const blockedHardwareApps = ['launchcalculator', 'launchapplication1', 'launchapplication2', 'launchmail']
    if (blockedHardwareApps.includes(_0x3a3) || blockedHardwareApps.includes(_0x3a4.toLowerCase())) {
      clearWinWatch()
      _0x3a2.preventDefault()
      _0x3a2.stopPropagation()
      _0x3a0?.('FORBIDDEN_CALCULATOR_KEY', `Tombol pintasan aplikasi eksternal (${_0x3a2.key}) diblokir`)
      return
    }

    // Jika tombol Win (Meta) ditekan:
    // - Jika Ctrl sudah ditahan (Ctrl + Win), anggap aman (menuju Win + Ctrl + O)
    // - Jika Win ditekan sendirian tanpa Ctrl, tunggu 400ms apakah Ctrl menyusul; jika tidak, suspend
    if (_0x3a3 === 'meta' || _0x3a3 === 'os') {
      // Tombol Windows ditekan: langsung kosongkan layar sebelum Shift+S (snip) sempat menyusul.
      // Selalu diberi batas waktu: bila menu Start terbuka, keyup tombol Windows tidak sampai ke
      // browser sehingga layar akan tetap hitam selamanya.
      raiseShield(1500)
      oskComboCompleted = _0x3a2.ctrlKey
      clearWinWatch()
      if (!_0x3a2.ctrlKey) {
        winTimer = setTimeout(() => {
          winTimer = null
          if (!oskComboCompleted) {
            _0x3a0?.('SHORTCUT_WIN', 'Percobaan menekan tombol sistem Windows (Meta)')
          }
        }, 400)
      }
      return
    }

    if (_0x3a2.metaKey) {
      // Begitu Ctrl ditekan bersama Win (Win + Ctrl), batalkan timer hukuman karena OS Windows akan menangkap huruf O
      if (_0x3a3 === 'control') {
        oskComboCompleted = true
        clearWinWatch()
        return
      }
      if (_0x3a2.ctrlKey && (_0x3a3 === 'o' || _0x3a4 === 'KeyO')) {
        oskComboCompleted = true
        clearWinWatch()
        return
      }
      // Kombinasi Win + tombol lain (Win+R, Win+E, Win+D, Win+Ctrl+D, dll) langsung suspend
      clearWinWatch()
      _0x3a2.preventDefault()
      _0x3a2.stopPropagation()
      _0x3a0?.(
        '\x53\x48\x4f\x52\x54\x43\x55\x54\x5f\x57\x49\x4e',
        `\x50\x65\x72\x63\x6f\x62\x61\x61\x6e\x20\x6d\x65\x6e\x65\x6b\x61\x6e\x20\x74\x6f\x6d\x62\x6f\x6c\x20\x73\x69\x73\x74\x65\x6d\x20\x57\x69\x6e\x64\x6f\x77\x73\x20\x28${_0x3a2.key}\x29`
      )
      return
    }

    if (_0x3a6 && (_0x3a3 === '\x74\x61\x62' || _0x3a3 === '\x66\x34' || _0x3a3 === '\x65\x73\x63\x61\x70\x65')) {
      _0x3a2.preventDefault()
      _0x3a2.stopPropagation()
      _0x3a0?.(
        '\x53\x48\x4f\x52\x54\x43\x55\x54\x5f\x41\x4c\x54',
        `\x50\x65\x72\x63\x6f\x62\x61\x61\x6e\x20\x6d\x65\x6e\x65\x6b\x61\x6e\x20\x73\x68\x6f\x72\x74\x63\x75\x74\x20\x41\x6c\x74\x2b${_0x3a2.key}`
      )
      return
    }

    const _0x3a8 = ['\x63', '\x76', '\x78', '\x61', '\x73', '\x70', '\x75', '\x72', '\x77', '\x74', '\x6e', '\x66', '\x67', '\x68', '\x6a', '\x6b']
    if (_0x3a5 && _0x3a8.includes(_0x3a3)) {
      _0x3a2.preventDefault()
      _0x3a2.stopPropagation()
      return
    }

    if (
      _0x3a3 === '\x66\x31\x32' ||
      _0x3a3 === '\x70\x72\x69\x6e\x74\x73\x63\x72\x65\x65\x6e' ||
      _0x3a4 === '\x50\x72\x69\x6e\x74\x53\x63\x72\x65\x65\x6e' ||
      (_0x3a5 && _0x3a2.shiftKey && ['\x69', '\x6a', '\x63'].includes(_0x3a3))
    ) {
      _0x3a2.preventDefault()
      _0x3a2.stopPropagation()
      _0x3a0?.(
        '\x53\x48\x4f\x52\x54\x43\x55\x54\x5f\x44\x45\x56\x54\x4f\x4f\x4c\x53',
        `\x50\x65\x72\x63\x6f\x62\x61\x61\x6e\x20\x6d\x65\x6d\x62\x75\x6b\x61\x20\x44\x65\x76\x54\x6f\x6f\x6c\x73\x20\x61\x74\x61\x75\x20\x53\x63\x72\x65\x65\x6e\x73\x68\x6f\x74\x20\x28${_0x3a2.key}\x29`
      )
    }
  }

  const handleWinKeyUp = (e) => {
    const k = (e.key || '').toLowerCase()
    // Windows menelan keydown PrintScreen; yang sampai ke browser hanya keyup-nya
    if (k === 'printscreen' || e.code === 'PrintScreen') {
      raiseShield(1500)
      wipeClipboard()
      _0x3a0?.('SCREENSHOT', 'Percobaan mengambil screenshot (tombol PrintScreen)')
      return
    }
    if (k === 'meta' || k === 'os') {
      // Layar ditampilkan lagi sesaat setelah tombol Windows dilepas
      raiseShield(400)
      if (winTimer && !oskComboCompleted) {
        clearWinWatch()
        _0x3a0?.('SHORTCUT_WIN', 'Percobaan membuka Start Menu Windows')
      }
    }
  }

  const _0x3a9 = (_0x3aa) => {
    _0x3aa.preventDefault()
    _0x3aa.stopPropagation()
  }

  const _0x3ab = (_0x3ac) => {
    if (_0x3ac.button === 3 || _0x3ac.button === 4) {
      _0x3ac.preventDefault()
      _0x3ac.stopPropagation()
      _0x3a0?.(
        '\x4d\x4f\x55\x53\x45\x5f\x4e\x41\x56\x5f\x42\x55\x54\x54\x4f\x4e',
        `\x50\x65\x72\x63\x6f\x62\x61\x61\x6e\x20\x6d\x65\x6e\x67\x67\x75\x6e\x61\x6b\x61\x6e\x20\x74\x6f\x6d\x62\x6f\x6c\x20\x6e\x61\x76\x69\x67\x61\x73\x69\x20\x6d\x6f\x75\x73\x65\x20\x28\x62\x75\x74\x74\x6f\x6e\x20${_0x3ac.button}\x29`
      )
    }
  }

  window.history.pushState(null, '', window.location.href)
  const _0x3ad = () => {
    window.history.pushState(null, '', window.location.href)
    _0x3a0?.(
      '\x42\x52\x4f\x57\x53\x45\x52\x5f\x48\x49\x53\x54\x4f\x52\x59\x5f\x4e\x41\x56',
      '\x50\x65\x72\x63\x6f\x62\x61\x61\x6e\x20\x6e\x61\x76\x69\x67\x61\x73\x69\x20\x42\x61\x63\x6b\x2f\x46\x6f\x72\x77\x61\x72\x64\x20\x62\x72\x6f\x77\x73\x65\x72\x20\x73\x61\x61\x74\x20\x75\x6a\x69\x61\x6e'
    )
  }

  window['\x61\x64\x64\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x6b\x65\x79\x64\x6f\x77\x6e', _0x3a1, { capture: !0 })
  window.addEventListener('keyup', handleWinKeyUp, { capture: true })
  // Kembali ke jendela ujian → pastikan layar tidak tertinggal hitam
  const onFocusBack = () => lowerShield()
  window.addEventListener('focus', onFocusBack)
  window['\x61\x64\x64\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x6d\x6f\x75\x73\x65\x64\x6f\x77\x6e', _0x3ab, { capture: !0 })
  window['\x61\x64\x64\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x6d\x6f\x75\x73\x65\x75\x70', _0x3ab, { capture: !0 })
  window['\x61\x64\x64\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x61\x75\x78\x63\x6c\x69\x63\x6b', _0x3ab, { capture: !0 })
  window['\x61\x64\x64\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x70\x6f\x70\x73\x74\x61\x74\x65', _0x3ad)
  document['\x61\x64\x64\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x63\x6f\x70\x79', _0x3a9, { capture: !0 })
  document['\x61\x64\x64\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x70\x61\x73\x74\x65', _0x3a9, { capture: !0 })
  document['\x61\x64\x64\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x63\x75\x74', _0x3a9, { capture: !0 })
  document['\x61\x64\x64\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x63\x6f\x6e\x74\x65\x78\x74\x6d\x65\x6e\x75', _0x3a9, { capture: !0 })

  return () => {
    clearWinWatch()
    lowerShield()
    document.documentElement.removeAttribute('data-cbt-exam')
    if (navigator.keyboard && typeof navigator.keyboard.unlock === '\x66\x75\x6e\x63\x74\x69\x6f\x6e') {
      navigator.keyboard.unlock()
    }
    window['\x72\x65\x6d\x6f\x76\x65\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x6b\x65\x79\x64\x6f\x77\x6e', _0x3a1, { capture: !0 })
    window.removeEventListener('keyup', handleWinKeyUp, { capture: true })
    window.removeEventListener('focus', onFocusBack)
    window['\x72\x65\x6d\x6f\x76\x65\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x6d\x6f\x75\x73\x65\x64\x6f\x77\x6e', _0x3ab, { capture: !0 })
    window['\x72\x65\x6d\x6f\x76\x65\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x6d\x6f\x75\x73\x65\x75\x70', _0x3ab, { capture: !0 })
    window['\x72\x65\x6d\x6f\x76\x65\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x61\x75\x78\x63\x6c\x69\x63\x6b', _0x3ab, { capture: !0 })
    window['\x72\x65\x6d\x6f\x76\x65\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x70\x6f\x70\x73\x74\x61\x74\x65', _0x3ad)
    document['\x72\x65\x6d\x6f\x76\x65\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x63\x6f\x70\x79', _0x3a9, { capture: !0 })
    document['\x72\x65\x6d\x6f\x76\x65\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x70\x61\x73\x74\x65', _0x3a9, { capture: !0 })
    document['\x72\x65\x6d\x6f\x76\x65\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x63\x75\x74', _0x3a9, { capture: !0 })
    document['\x72\x65\x6d\x6f\x76\x65\x45\x76\x65\x6e\x74\x4c\x69\x73\x74\x65\x6e\x65\x72']('\x63\x6f\x6e\x74\x65\x78\x74\x6d\x65\x6e\x75', _0x3a9, { capture: !0 })
  }
}

export function isGuardActive() {
  return _0x1a1
}

export function setSessionGuard(_0x3ae, _0x3af = {}) {
  _0x1a1 = _0x3ae

  if (!_0x3ae) {
    _0x1a2.forEach((_0x3b0) => {
      try {
        _0x3b0()
      } catch { /* ignore */ }
    })
    _0x1a2 = []

    // Sengaja TIDAK keluar dari layar penuh di sini: notifikasi suspend tetap tampil
    // dalam layar penuh. Halaman tujuan yang memutuskan kapan keluar.
    return !1
  }

  if (_0x1a2.length > 0) return !0

  _0x1a2 = [
    startFrameDriftMonitor(_0x3af.onBackgroundDetected || (() => {})),
    startShortcutBlocker(_0x3af.onViolation || (() => {})),
  ]
  return !0
}

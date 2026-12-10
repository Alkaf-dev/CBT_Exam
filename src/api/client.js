const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/cbt-api'

// Server sesekali menolak koneksi database sesaat (batas koneksi hosting saat ramai).
// Respons itu (503 + db_retry) dikirim sebelum ada data yang diubah, jadi aman diulang.
const DB_RETRY_DELAYS = [800, 2000, 4000]
// Saat hosting mentok batas resource, file sesi login bisa gagal terbaca sesaat sehingga
// server menjawab 401 padahal santri masih login. Ulangi singkat sebelum dianggap logout.
// Endpoint /auth/* tidak diulang (401 di sana memang berarti belum login / password salah).
const AUTH_RETRY_DELAYS = [1000, 2500]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Batas tunggu default. Tanpa batas, permintaan yang macet di jaringan/CDN membuat layar
// (mis. "Mengirim jawaban...") menunggu selamanya tanpa pesan dan tanpa kirim ulang.
// options.timeoutMs = 0 → tanpa batas (dipakai untuk unggah file & impor data besar).
const DEFAULT_TIMEOUT_MS = 30000

export async function apiRequest(endpoint, options = {}) {
  let authAttempt = 0
  for (let attempt = 0; ; attempt++) {
    try {
      return await apiRequestOnce(endpoint, options)
    } catch (err) {
      if (err.status === 401 && !endpoint.startsWith('/auth/') && authAttempt < AUTH_RETRY_DELAYS.length) {
        await sleep(AUTH_RETRY_DELAYS[authAttempt++])
        continue
      }
      if (!err.data?.db_retry || attempt >= DB_RETRY_DELAYS.length) throw err
      await sleep(DB_RETRY_DELAYS[attempt] + Math.random() * 500)
    }
  }
}

async function apiRequestOnce(endpoint, options) {
  const isFormData = options.body instanceof FormData
  const timeoutMs = options.timeoutMs ?? (isFormData ? 0 : DEFAULT_TIMEOUT_MS)
  const controller = timeoutMs > 0 ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null

  let response
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      signal: controller?.signal,
      method: options.method || 'GET',
      credentials: 'include',
      headers: isFormData
        ? { ...(options.headers || {}) }
        : {
            'Content-Type': 'application/json',
            ...(options.headers || {}),
          },
      body: isFormData
        ? options.body
        : options.body !== undefined
          ? JSON.stringify(options.body)
          : undefined,
    })
  } catch (e) {
    clearTimeout(timer)
    const err = new Error(
      e?.name === 'AbortError'
        ? 'Server tidak merespons. Periksa koneksi internet lalu coba lagi.'
        : 'Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.',
    )
    err.status = 0
    err.network = true
    throw err
  }

  let invalid = false
  const payload = await response.json().catch(() => {
    invalid = true
    return {
      success: false,
      // Biasanya halaman HTML dari CDN/hosting (pemeriksaan keamanan, server sibuk), bukan dari aplikasi
      message: 'Server sedang sibuk atau koneksi terganggu. Coba lagi sebentar.',
    }
  })
  clearTimeout(timer)

  if (!response.ok || !payload.success) {
    const err = new Error(payload.message || 'Terjadi kesalahan pada server.')
    err.status = response.status
    err.data = payload.data || null
    err.invalidResponse = invalid
    throw err
  }

  return payload
}

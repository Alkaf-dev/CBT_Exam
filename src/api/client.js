const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/cbt-api'

// Server sesekali menolak koneksi database sesaat (batas koneksi hosting saat ramai).
// Respons itu (503 + db_retry) dikirim sebelum ada data yang diubah, jadi aman diulang.
const DB_RETRY_DELAYS = [800, 2000, 4000]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export async function apiRequest(endpoint, options = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await apiRequestOnce(endpoint, options)
    } catch (err) {
      if (!err.data?.db_retry || attempt >= DB_RETRY_DELAYS.length) throw err
      await sleep(DB_RETRY_DELAYS[attempt] + Math.random() * 500)
    }
  }
}

async function apiRequestOnce(endpoint, options) {
  const isFormData = options.body instanceof FormData

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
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

  const payload = await response.json().catch(() => ({
    success: false,
    message: 'Respon server tidak valid.',
  }))

  if (!response.ok || !payload.success) {
    const err = new Error(payload.message || 'Terjadi kesalahan pada server.')
    err.status = response.status
    err.data = payload.data || null
    throw err
  }

  return payload
}

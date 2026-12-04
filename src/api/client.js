const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/cbt-api'

export async function apiRequest(endpoint, options = {}) {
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

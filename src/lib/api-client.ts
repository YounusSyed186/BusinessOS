'use client'

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly details?: unknown) {
    super(message)
    this.name = 'ApiError'
  }
}

export async function apiRequest<T>(
  url: string,
  init: RequestInit = {},
  retries = init.method && init.method !== 'GET' ? 0 : 1
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, {
        ...init,
        headers: {
          ...(init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
          ...init.headers,
        },
        credentials: 'same-origin',
      })
      const payload = await response.json().catch(() => null)
      if (response.status === 401) {
        const next = encodeURIComponent(window.location.pathname + window.location.search)
        window.location.assign(`/auth/login?next=${next}`)
        throw new ApiError('Your session has expired. Please sign in again.', 401)
      }
      if (!response.ok || !payload?.success) {
        throw new ApiError(payload?.error || 'The request could not be completed.', response.status, payload?.details)
      }
      return payload as T
    } catch (error) {
      if (error instanceof ApiError || attempt >= retries) throw error
      await new Promise(resolve => setTimeout(resolve, 300 * (attempt + 1)))
    }
  }
}

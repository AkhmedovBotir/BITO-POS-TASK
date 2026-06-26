import axios, { AxiosError } from 'axios'
import type { ApiErrorBody } from './types'
import { clearToken, getToken } from './token'

export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ??
  'http://localhost:4000'

// Fired when the server returns 401 — the auth layer listens and logs out.
export const UNAUTHORIZED_EVENT = 'bito:unauthorized'

/**
 * Normalized error thrown for every failed request, regardless of transport vs.
 * API-level failure. Components inspect `code` / `details` to drive UX.
 */
export class ApiError extends Error {
  readonly code: string
  readonly status: number
  readonly details?: unknown

  constructor(
    message: string,
    code: string,
    status: number,
    details?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.details = details
  }
}

export const http = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
})

http.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

http.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorBody>) => {
    // Map the consistent { error: { code, message, details } } envelope.
    const status = error.response?.status ?? 0
    const body = error.response?.data

    if (status === 401) {
      // Session expired / invalid — let the app tear down auth state.
      clearToken()
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT))
    }

    if (body && typeof body === 'object' && 'error' in body && body.error) {
      return Promise.reject(
        new ApiError(
          body.error.message ?? 'Request failed',
          body.error.code ?? 'UNKNOWN',
          status,
          body.error.details,
        ),
      )
    }

    // Network error or non-enveloped failure.
    const message =
      status === 0
        ? 'Network error — is the API running on ' + API_BASE_URL + '?'
        : error.message || 'Request failed'
    return Promise.reject(new ApiError(message, 'NETWORK', status))
  },
)

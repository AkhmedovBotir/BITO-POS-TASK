import { useCallback, useEffect, useMemo, useState } from 'react'
import * as api from '../api/endpoints'
import { UNAUTHORIZED_EVENT } from '../api/client'
import { clearToken, getToken, setToken } from '../api/token'
import type { User } from '../api/types'
import { AuthContext, type AuthState } from './context'

const USER_KEY = 'bito.user'

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? (JSON.parse(raw) as User) : null
  } catch {
    return null
  }
}

function writeStoredUser(user: User | null): void {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
    else localStorage.removeItem(USER_KEY)
  } catch {
    // ignore
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isBootstrapping, setIsBootstrapping] = useState(true)

  const logout = useCallback(() => {
    clearToken()
    writeStoredUser(null)
    setUser(null)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login(email, password)
    setToken(res.token)
    writeStoredUser(res.user)
    setUser(res.user)
    return res.user
  }, [])

  // Validate any stored token on load and hydrate the role from the server.
  useEffect(() => {
    let cancelled = false

    async function bootstrap() {
      if (!getToken()) {
        setIsBootstrapping(false)
        return
      }
      try {
        const { auth } = await api.getMe()
        if (cancelled) return
        const stored = readStoredUser()
        // Trust the server's role; fall back to stored profile for name/email.
        const hydrated: User = {
          id: stored?.id ?? auth.userId,
          name: stored?.name ?? auth.userId,
          email: stored?.email ?? '',
          role: auth.role,
          tenantId: auth.tenantId,
        }
        setUser(hydrated)
        writeStoredUser(hydrated)
      } catch {
        // 401 handled by interceptor; clear anything stale.
        if (!cancelled) logout()
      } finally {
        if (!cancelled) setIsBootstrapping(false)
      }
    }

    void bootstrap()
    return () => {
      cancelled = true
    }
  }, [logout])

  // Any 401 from the API tears down the session.
  useEffect(() => {
    const onUnauthorized = () => {
      writeStoredUser(null)
      setUser(null)
    }
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      user,
      role: user?.role ?? null,
      isAuthenticated: Boolean(user),
      isBootstrapping,
      login,
      logout,
    }),
    [user, isBootstrapping, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

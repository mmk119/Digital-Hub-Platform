// Who is signed in. On load we ask GET /api/auth/me: the httpOnly cookies prove who it is,
// so nothing about the sign in is ever kept in localStorage.

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, setUnauthorizedHandler } from '../api/client'
import { Spinner } from '../components'
import { AuthContext, type AuthState } from './AuthContext'
import type { AuthUser } from './roles'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    const controller = new AbortController()

    api
      .get<{ data: AuthUser }>('/auth/me', { signal: controller.signal })
      .then((body) => setUser(body.data))
      .catch(() => setUser(null))
      .finally(() => {
        if (!controller.signal.aborted) {
          setChecking(false)
        }
      })

    return () => controller.abort()
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    const body = await api.post<{ data: AuthUser }>('/auth/login', { email, password })
    setUser(body.data)
    return body.data
  }, [])

  const signOut = useCallback(async () => {
    // Signed out on this screen even if the server can't be reached
    await api.post('/auth/logout').catch(() => undefined)
    setUser(null)
  }, [])

  // A 401 that a refresh can't fix sends the person back to the sign in page
  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null))
    return () => setUnauthorizedHandler(null)
  }, [])

  const value = useMemo<AuthState>(() => ({ user, signIn, signOut }), [user, signIn, signOut])

  if (checking) {
    return (
      <div
        role="status"
        className="flex min-h-screen items-center justify-center gap-3 bg-page text-[15px] text-muted"
      >
        <Spinner />
        Checking your sign in
      </div>
    )
  }

  return <AuthContext value={value}>{children}</AuthContext>
}

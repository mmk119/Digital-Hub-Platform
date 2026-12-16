// Who is signed in. Day 1: a seed user picked in development (sent as X-Dev-User-Id).
// SCRUM-24 replaces this with GET /api/auth/me and the sign in cookies; pages keep using useAuth().

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { setDevUserId, setUnauthorizedHandler } from '../api/client'
import { AuthContext, type AuthState } from './AuthContext'
import { findDevUser, readDevUserId, saveDevUserId } from './devUsers'
import type { AuthUser } from './roles'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const userId = readDevUserId()
    setDevUserId(userId)
    return findDevUser(userId)
  })

  const switchDevUser = useCallback((userId: number) => {
    saveDevUserId(userId)
    setDevUserId(userId)
    setUser(findDevUser(userId))
  }, [])

  const signOut = useCallback(() => {
    setDevUserId(null)
    setUser(null)
  }, [])

  // A 401 that a refresh can't fix sends the person back to the sign in page
  useEffect(() => {
    setUnauthorizedHandler(signOut)
    return () => setUnauthorizedHandler(null)
  }, [signOut])

  const value = useMemo<AuthState>(
    () => ({ user, switchDevUser, signOut }),
    [user, switchDevUser, signOut],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}

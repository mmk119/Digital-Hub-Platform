import { createContext, useContext } from 'react'
import type { AuthUser } from './roles'

export interface AuthState {
  user: AuthUser | null
  // Development only: act as another seed user
  switchDevUser: (userId: number) => void
  signOut: () => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const auth = useContext(AuthContext)

  if (!auth) {
    throw new Error('useAuth must be used inside <AuthProvider>.')
  }

  return auth
}

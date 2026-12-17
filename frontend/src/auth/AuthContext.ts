import { createContext, useContext } from 'react'
import type { AuthUser } from './roles'

export interface AuthState {
  // null when nobody is signed in
  user: AuthUser | null
  // Throws an ApiError when the email or password is wrong
  signIn: (email: string, password: string) => Promise<AuthUser>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const auth = useContext(AuthContext)

  if (!auth) {
    throw new Error('useAuth must be used inside <AuthProvider>.')
  }

  return auth
}

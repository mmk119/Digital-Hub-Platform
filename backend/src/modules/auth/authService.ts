// Auth module service: signs people in, rotates the refresh token and signs them out.
// It never uses req or res.

import bcrypt from 'bcryptjs'
import { parseInput } from '../../common/schemas'
import { withTransaction } from '../../db/transaction'
import { HttpError } from '../../errors/HttpError'
import {
  authRepository,
  type Database,
  type SignedInUser,
  type UserAccount,
} from './authRepository'
import { loginSchema } from './authSchema'
import { createAccessToken, createRefreshToken, hashRefreshToken } from './authTokens'

export interface SignInResult {
  user: SignedInUser
  accessToken: string
  refreshToken: string
}

// The same message for a wrong email and a wrong password, so nobody can test which emails exist
const WRONG_SIGN_IN = 'Email or password is wrong.'

// Checked when the email doesn't exist, so a wrong email takes as long as a wrong password
const UNUSED_HASH = '$2b$10$69HdNHYHX9M.NpY6fxaktONwRbUDeLR6WLvyVv2LRvShi.R3uHirm'

// Removes isActive (and anything else) before the user leaves the API
function toSignedInUser(account: UserAccount): SignedInUser {
  return {
    userId: account.userId,
    fullName: account.fullName,
    email: account.email,
    role: account.role,
    isLead: account.isLead,
  }
}

// A new refresh token is saved for every sign in, so each browser has its own
async function startSession(account: UserAccount, db?: Database): Promise<SignInResult> {
  const refresh = createRefreshToken()
  await authRepository.saveRefreshToken(account.userId, refresh.tokenHash, refresh.expiresAt, db)

  return {
    user: toSignedInUser(account),
    accessToken: createAccessToken(account.userId, account.role),
    refreshToken: refresh.token,
  }
}

export const authService = {
  async login(input: unknown): Promise<SignInResult> {
    const { email, password } = parseInput(loginSchema, input)
    const account = await authRepository.findAccountByEmail(email)

    const passwordMatches = await bcrypt.compare(password, account?.passwordHash ?? UNUSED_HASH)

    if (!account || !passwordMatches) {
      throw new HttpError(401, WRONG_SIGN_IN)
    }

    // Only said after the right password, so it doesn't leak which accounts exist
    if (!account.isActive) {
      throw new HttpError(403, 'This account is turned off. Contact the admin.')
    }

    return startSession(account)
  },

  // Gives a new pair of tokens and revokes the old refresh token, or null to sign out
  async refresh(refreshToken: string | null): Promise<SignInResult | null> {
    if (!refreshToken) {
      return null
    }

    return withTransaction(async (client) => {
      const userId = await authRepository.useRefreshToken(hashRefreshToken(refreshToken), client)

      if (!userId) {
        return null
      }

      // The old token stays revoked even when the account was turned off meanwhile
      const account = await authRepository.findAccountById(userId, client)

      if (!account?.isActive) {
        return null
      }

      return startSession(account, client)
    })
  },

  async logout(refreshToken: string | null): Promise<void> {
    if (refreshToken) {
      await authRepository.revokeRefreshToken(hashRefreshToken(refreshToken))
    }
  },

  async getSignedInUser(userId: number): Promise<SignedInUser> {
    const account = await authRepository.findAccountById(userId)

    if (!account?.isActive) {
      throw new HttpError(401, 'Authentication required.')
    }

    return toSignedInUser(account)
  },
}

// Auth module tokens and cookies.
// The access token is a short JWT with the user id and role, so normal requests never read Users.
// The refresh token is a long random string, and the database only keeps its SHA-256 hash,
// so a leaked table can't sign anyone in.

import { createHash, randomBytes } from 'node:crypto'
import type { CookieOptions, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { env, isProduction } from '../../config/env'
import type { AuthUser, UserRole } from '../../middleware/auth'

const ROLES: readonly UserRole[] = ['Director', 'Admin', 'Trainer', 'EmploymentOfficer', 'Trainee']

const ACCESS_TOKEN_MINUTES = 15
const REFRESH_TOKEN_DAYS = 7

const ACCESS_COOKIE = 'accessToken'
const REFRESH_COOKIE = 'refreshToken'

const accessCookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: isProduction,
  path: '/',
}

// The browser only sends the refresh cookie to /api/auth, never to the other routes
const refreshCookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: isProduction,
  path: '/api/auth',
}

// Signed with our secret, so nobody can change the id or the role inside it
export function createAccessToken(userId: number, role: UserRole): string {
  return jwt.sign({ role }, env.jwtAccessSecret, {
    subject: String(userId),
    expiresIn: ACCESS_TOKEN_MINUTES * 60,
    algorithm: 'HS256',
  })
}

// Gives the user id and role, or null when the token is fake, changed, expired or too old
// (a token from before the role was added has no role, so that person just signs in again)
export function readAccessToken(token: string): AuthUser | null {
  try {
    const payload = jwt.verify(token, env.jwtAccessSecret, { algorithms: ['HS256'] })

    if (typeof payload === 'string' || !payload.sub || !/^\d{1,10}$/.test(payload.sub)) {
      return null
    }

    const role = payload.role as UserRole

    if (!ROLES.includes(role)) {
      return null
    }

    return { id: Number(payload.sub), role }
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return null
    }
    throw error
  }
}

export function createRefreshToken(): { token: string; tokenHash: string; expiresAt: Date } {
  const token = randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000)

  return { token, tokenHash: hashRefreshToken(token), expiresAt }
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function setSignInCookies(res: Response, accessToken: string, refreshToken: string): void {
  res.cookie(ACCESS_COOKIE, accessToken, {
    ...accessCookieOptions,
    maxAge: ACCESS_TOKEN_MINUTES * 60 * 1000,
  })
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...refreshCookieOptions,
    maxAge: REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
  })
}

export function clearSignInCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE, accessCookieOptions)
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions)
}

export function readAccessCookie(req: Request): string | null {
  return readCookie(req, ACCESS_COOKIE)
}

export function readRefreshCookie(req: Request): string | null {
  return readCookie(req, REFRESH_COOKIE)
}

function readCookie(req: Request, name: string): string | null {
  const value: unknown = req.cookies?.[name]
  return typeof value === 'string' && value.length > 0 ? value : null
}

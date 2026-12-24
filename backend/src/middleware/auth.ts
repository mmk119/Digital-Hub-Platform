// Who is calling: requireAuth reads the access token cookie, requireRole checks the role.
// The signed token already holds the id and role, so a signed in request never reads Users.
// Turning an account off or changing a role takes effect within 15 minutes, when the access token
// expires: the refresh token is revoked at once, so it can't be renewed.
// Tests and Postman can still send X-Dev-User-Id when ALLOW_DEV_USER_HEADER=true (never in production);
// only that development header looks the user up, because it carries just an id.

import type { RequestHandler } from 'express'
import { parseId } from '../common/schemas'
import { env } from '../config/env'
import { pool } from '../db/database'
import { HttpError } from '../errors/HttpError'
import { readAccessCookie, readAccessToken } from '../modules/auth/authTokens'

// The same 5 values as the user_role type in the database
export type UserRole = 'Director' | 'Admin' | 'Trainer' | 'EmploymentOfficer' | 'Trainee'

export interface AuthUser {
  id: number
  role: UserRole
}

// The development header that says which seed user is calling, ex: X-Dev-User-Id: 3
export const DEV_USER_HEADER = 'X-Dev-User-Id'

// Development only: the header has just an id, so the role comes from the database
async function findDevUser(header: string): Promise<AuthUser | null> {
  const result = await pool.query<AuthUser & { isActive: boolean }>(
    `SELECT UserID AS "id", Role AS "role", IsActive AS "isActive"
     FROM Users WHERE UserID = $1`,
    [parseId(header, DEV_USER_HEADER)],
  )
  const user = result.rows[0]

  // Unknown and turned off accounts get the same answer
  return user?.isActive ? { id: user.id, role: user.role } : null
}

export const requireAuth: RequestHandler = async (req, _res, next): Promise<void> => {
  const token = readAccessCookie(req)
  const header = req.get(DEV_USER_HEADER)

  // An expired cookie gives 401, so the frontend refreshes it instead of using the header
  const user = token
    ? readAccessToken(token)
    : env.allowDevUserHeader && header
      ? await findDevUser(header)
      : null

  if (!user) {
    throw new HttpError(401, 'Authentication required.')
  }

  req.user = user
  next()
}

// Only the listed roles pass: 401 without a user, 403 for any other role
export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  return (req, _res, next): void => {
    if (!req.user) {
      throw new HttpError(401, 'Authentication required.')
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new HttpError(403, "You don't have access to this.")
    }

    next()
  }
}

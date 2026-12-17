// Who is calling: requireAuth reads the access token cookie, requireRole checks the role.
// Tests and Postman can still send X-Dev-User-Id when ALLOW_DEV_USER_HEADER=true (never in production).

import type { Request, RequestHandler } from 'express'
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

// The user id from the cookie, or from the dev header when it is allowed
function findCallerId(req: Request): number | null {
  const token = readAccessCookie(req)

  // An expired cookie gives 401, so the frontend refreshes it instead of using the header
  if (token) {
    return readAccessToken(token)
  }

  const header = req.get(DEV_USER_HEADER)

  if (env.allowDevUserHeader && header) {
    return parseId(header, DEV_USER_HEADER)
  }

  return null
}

export const requireAuth: RequestHandler = async (req, _res, next): Promise<void> => {
  const userId = findCallerId(req)

  if (!userId) {
    throw new HttpError(401, 'Authentication required.')
  }

  // Checked on every call, so turning an account off works right away
  const result = await pool.query<AuthUser & { isActive: boolean }>(
    `SELECT UserID AS "id", Role AS "role", IsActive AS "isActive"
     FROM Users WHERE UserID = $1`,
    [userId],
  )
  const user = result.rows[0]

  // Unknown and turned off accounts get the same answer
  if (!user || !user.isActive) {
    throw new HttpError(401, 'Authentication required.')
  }

  req.user = { id: user.id, role: user.role }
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

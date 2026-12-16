// Day 1 stub so every module can be built and tested before real sign in.
// SCRUM-24 (Day 2) replaces requireAuth with the JWT cookie check; requireRole stays the same.

import type { RequestHandler } from 'express'
import { parseId } from '../common/schemas'
import { isProduction } from '../config/env'
import { pool } from '../db/database'
import { HttpError } from '../errors/HttpError'

// The same 5 values as the user_role type in the database
export type UserRole = 'Director' | 'Admin' | 'Trainer' | 'EmploymentOfficer' | 'Trainee'

export interface AuthUser {
  id: number
  role: UserRole
}

// The development header that says which seed user is calling, ex: X-Dev-User-Id: 3
export const DEV_USER_HEADER = 'X-Dev-User-Id'

export const requireAuth: RequestHandler = async (req, _res, next): Promise<void> => {
  // The stub never works in production
  if (isProduction) {
    throw new HttpError(401, 'Authentication required.')
  }

  const header = req.get(DEV_USER_HEADER)

  if (!header) {
    throw new HttpError(401, 'Authentication required.')
  }

  const userId = parseId(header, DEV_USER_HEADER)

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

// Who can reach which data, after requireRole has checked the role.
// Trainers only see their own cohorts, only a lead trainer runs AI matching,
// and a trainee only ever sees their own data.

import type { Request, RequestHandler } from 'express'
import { parseId } from '../common/schemas'
import { pool } from '../db/database'
import { HttpError } from '../errors/HttpError'
import type { AuthUser } from './auth'

// True when the user teaches in this cohort (any position: Lead or Instructor)
export async function isCohortStaff(userId: number, cohortId: number): Promise<boolean> {
  const result = await pool.query<{ found: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM CohortStaff WHERE UserID = $1 AND CohortID = $2
     ) AS "found"`,
    [userId, cohortId],
  )
  return result.rows[0].found
}

// True when the user is Lead on the cohort's own track in a cohort that isn't closed,
// the same rule as isLead in /auth/me. A Lead of English is not the lead trainer.
export async function isLeadTrainer(userId: number): Promise<boolean> {
  const result = await pool.query<{ found: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM CohortStaff cs
       JOIN Cohorts c ON c.CohortID = cs.CohortID
       WHERE cs.UserID = $1 AND cs.Position = 'Lead' AND cs.TrackID = c.TrackID
         AND c.Status <> 'Closed'
     ) AS "found"`,
    [userId],
  )
  return result.rows[0].found
}

// A trainee asking for someone else's data gets 404, as if it didn't exist
export function assertOwnData(user: AuthUser, userId: number): void {
  if (user.role === 'Trainee' && user.id !== userId) {
    throw new HttpError(404, 'Not found.')
  }
}

function signedInUser(req: Request): AuthUser {
  if (!req.user) {
    throw new HttpError(401, 'Authentication required.')
  }
  return req.user
}

// For /cohorts/:id style routes: Director and Admin pass, a trainer only for their own cohort
export function requireCohortStaff(param = 'id'): RequestHandler {
  return async (req, _res, next): Promise<void> => {
    const user = signedInUser(req)
    const cohortId = parseId(req.params[param], param)

    if (user.role === 'Director' || user.role === 'Admin') {
      return next()
    }

    if (user.role !== 'Trainer') {
      throw new HttpError(403, "You don't have access to this.")
    }

    // Another trainer's cohort answers 404, so trainers can't find out which cohorts exist
    if (!(await isCohortStaff(user.id, cohortId))) {
      throw new HttpError(404, 'Cohort not found.')
    }

    next()
  }
}

// For AI matching: the director, or a trainer who is Lead in an open cohort
export const requireLeadTrainer: RequestHandler = async (req, _res, next): Promise<void> => {
  const user = signedInUser(req)

  if (user.role === 'Director') {
    return next()
  }

  if (user.role !== 'Trainer' || !(await isLeadTrainer(user.id))) {
    throw new HttpError(403, 'Only the lead trainer can do this.')
  }

  next()
}

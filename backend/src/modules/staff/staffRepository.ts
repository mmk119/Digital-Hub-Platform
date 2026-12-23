// Staff module repository: the SQL for staff accounts, nothing else.

import type { PoolClient } from 'pg'
import { pool } from '../../db/database'
import { likePattern } from '../../utils/like'
import type { ListStaffQuery, StaffRole } from './staffSchema'

export interface StaffMember {
  userId: number
  fullName: string
  email: string
  role: StaffRole
  isActive: boolean
  // Lead trainer of a cohort that isn't closed
  isLead: boolean
  // The cohorts they teach in, newest first
  cohorts: { cohortId: number; cohortNumber: number }[]
}

// The pool, or one client inside a transaction
type Database = typeof pool | PoolClient

const staffColumns = `
  u.UserID AS "userId", u.FullName AS "fullName", u.Email AS "email", u.Role AS "role",
  u.IsActive AS "isActive",
  EXISTS (
    SELECT 1 FROM CohortStaff cs JOIN Cohorts c ON c.CohortID = cs.CohortID
    WHERE cs.UserID = u.UserID AND cs.Position = 'Lead' AND cs.TrackID = c.TrackID
      AND c.Status <> 'Closed'
  ) AS "isLead",
  COALESCE((
    SELECT json_agg(json_build_object('cohortId', c.CohortID, 'cohortNumber', c.CohortNumber)
                    ORDER BY c.CohortNumber DESC)
    FROM Cohorts c
    WHERE c.CohortID IN (SELECT cs.CohortID FROM CohortStaff cs WHERE cs.UserID = u.UserID)
  ), '[]') AS "cohorts"`

export const staffRepository = {
  async list(query: ListStaffQuery): Promise<StaffMember[]> {
    // Each filter adds one condition and one parameter, so nothing from the user becomes SQL
    const conditions = [`u.Role <> 'Trainee'`]
    const params: unknown[] = []

    if (query.role) {
      params.push(query.role)
      conditions.push(`u.Role = $${params.length}`)
    }

    if (query.active) {
      params.push(query.active === 'true')
      conditions.push(`u.IsActive = $${params.length}`)
    }

    if (query.search) {
      params.push(likePattern(query.search))
      conditions.push(`(u.FullName ILIKE $${params.length} OR u.Email ILIKE $${params.length})`)
    }

    const result = await pool.query<StaffMember>(
      `SELECT ${staffColumns} FROM Users u
       WHERE ${conditions.join(' AND ')}
       ORDER BY u.IsActive DESC, u.FullName`,
      params,
    )
    return result.rows
  },

  // Trainees are not staff, so they are never found here
  async findById(userId: number, db: Database = pool): Promise<StaffMember | null> {
    const result = await db.query<StaffMember>(
      `SELECT ${staffColumns} FROM Users u WHERE u.UserID = $1 AND u.Role <> 'Trainee'`,
      [userId],
    )
    return result.rows[0] ?? null
  },

  // Locks the row, so two admins can't change the same account at the same time
  async lockById(userId: number, client: PoolClient): Promise<{ role: StaffRole } | null> {
    const result = await client.query<{ role: StaffRole }>(
      `SELECT Role AS "role" FROM Users WHERE UserID = $1 AND Role <> 'Trainee' FOR UPDATE`,
      [userId],
    )
    return result.rows[0] ?? null
  },

  async isInAnyCohort(userId: number, client: PoolClient): Promise<boolean> {
    const result = await client.query<{ found: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM CohortStaff WHERE UserID = $1) AS "found"',
      [userId],
    )
    return result.rows[0].found
  },

  async create(
    input: { fullName: string; email: string; role: StaffRole; passwordHash: string },
    db: Database = pool,
  ): Promise<number> {
    const result = await db.query<{ userId: number }>(
      `INSERT INTO Users (FullName, Email, PasswordHash, Role)
       VALUES ($1, $2, $3, $4) RETURNING UserID AS "userId"`,
      [input.fullName, input.email, input.passwordHash, input.role],
    )
    return result.rows[0].userId
  },

  async update(
    userId: number,
    input: { fullName: string; role: StaffRole },
    client: PoolClient,
  ): Promise<void> {
    await client.query('UPDATE Users SET FullName = $2, Role = $3 WHERE UserID = $1', [
      userId,
      input.fullName,
      input.role,
    ])
  },

  async setActive(userId: number, isActive: boolean, client: PoolClient): Promise<void> {
    await client.query('UPDATE Users SET IsActive = $2 WHERE UserID = $1', [userId, isActive])
  },

  // Signs a turned off person out on every device
  async revokeRefreshTokens(userId: number, client: PoolClient): Promise<void> {
    await client.query(
      `UPDATE RefreshTokens SET RevokedAt = CURRENT_TIMESTAMP
       WHERE UserID = $1 AND RevokedAt IS NULL`,
      [userId],
    )
  },
}

// Auth module repository: the SQL for Users and RefreshTokens, nothing else.

import type { Pool, PoolClient } from 'pg'
import { pool } from '../../db/database'
import type { UserRole } from '../../middleware/auth'

// What the frontend gets back about the signed in person (never the password hash)
export interface SignedInUser {
  userId: number
  fullName: string
  email: string
  role: UserRole
  // Lead trainer of a cohort that isn't closed: can run AI matching
  isLead: boolean
}

// Turned off accounts keep their history but can't sign in
export interface UserAccount extends SignedInUser {
  isActive: boolean
}

interface AccountWithPassword extends UserAccount {
  passwordHash: string
}

// The pool, or one client inside a transaction
export type Database = Pool | PoolClient

const userColumns = `
  u.UserID AS "userId", u.FullName AS "fullName", u.Email AS "email", u.Role AS "role",
  u.IsActive AS "isActive",
  EXISTS (
    SELECT 1 FROM CohortStaff cs
    JOIN Cohorts c ON c.CohortID = cs.CohortID
    WHERE cs.UserID = u.UserID AND cs.Position = 'Lead' AND cs.TrackID = c.TrackID
      AND c.Status <> 'Closed'
  ) AS "isLead"`

export const authRepository = {
  async findAccountByEmail(email: string): Promise<AccountWithPassword | null> {
    const result = await pool.query<AccountWithPassword>(
      `SELECT ${userColumns}, u.PasswordHash AS "passwordHash"
       FROM Users u WHERE u.Email = $1`,
      [email],
    )
    return result.rows[0] ?? null
  },

  async findAccountById(userId: number, db: Database = pool): Promise<UserAccount | null> {
    const result = await db.query<UserAccount>(
      `SELECT ${userColumns} FROM Users u WHERE u.UserID = $1`,
      [userId],
    )
    return result.rows[0] ?? null
  },

  async saveRefreshToken(
    userId: number,
    tokenHash: string,
    expiresAt: Date,
    db: Database = pool,
  ): Promise<void> {
    await db.query(`INSERT INTO RefreshTokens (UserID, TokenHash, ExpiresAt) VALUES ($1, $2, $3)`, [
      userId,
      tokenHash,
      expiresAt,
    ])
  },

  // Revokes the token only if it is still good, and says whose it was.
  // It is one UPDATE, so two calls with the same token can't both get a new one.
  async useRefreshToken(tokenHash: string, db: Database = pool): Promise<number | null> {
    const result = await db.query<{ userId: number }>(
      `UPDATE RefreshTokens SET RevokedAt = CURRENT_TIMESTAMP
       WHERE TokenHash = $1 AND RevokedAt IS NULL AND ExpiresAt > CURRENT_TIMESTAMP
       RETURNING UserID AS "userId"`,
      [tokenHash],
    )
    return result.rows[0]?.userId ?? null
  },

  async revokeRefreshToken(tokenHash: string): Promise<void> {
    await pool.query(
      `UPDATE RefreshTokens SET RevokedAt = CURRENT_TIMESTAMP
       WHERE TokenHash = $1 AND RevokedAt IS NULL`,
      [tokenHash],
    )
  },
}

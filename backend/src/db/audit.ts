// The audit log: who did what and when. Rows are only added, never changed.
// userId is the signed in person who acted, or null when nobody is signed in (a failed sign in).
// details never hold a password, a token or an email: only ids, statuses and roles.
import type { Pool, PoolClient } from 'pg'
import { pool } from './database'

export type AuditAction =
  | 'auth.login_failed'
  | 'auth.refresh_reused'
  | 'staff.create'
  | 'staff.update'
  | 'staff.status'
  | 'trainee.create'
  | 'trainee.enrollment'
  | 'attendance.correct'
  | 'absence.review'
  | 'holiday.add'
  | 'holiday.remove'
  | 'match.answer'
  | 'placement.outcome'

export interface AuditEntry {
  userId: number | null
  action: AuditAction
  entity: string
  entityId: number | null
  details?: Record<string, unknown>
}

// Pass the transaction's client, so the log is saved only when the change is saved
export async function writeAudit(entry: AuditEntry, db: Pool | PoolClient = pool): Promise<void> {
  await db.query(
    `INSERT INTO AuditLogs (UserID, Action, Entity, EntityID, Details)
     VALUES ($1, $2, $3, $4, $5)`,
    [entry.userId, entry.action, entry.entity, entry.entityId, entry.details ?? null],
  )
}

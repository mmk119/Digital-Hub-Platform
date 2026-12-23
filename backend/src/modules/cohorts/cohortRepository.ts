// Cohorts module repository: the SQL for Tracks, Cohorts, Enrollments and CohortStaff, nothing else.
// Values always go in as $1, $2... never glued into the SQL text.

import type { PoolClient } from 'pg'
import { pool } from '../../db/database'
import { likePattern } from '../../utils/like'
import type {
  AssignStaffInput,
  CohortInput,
  CohortStatus,
  ListCohortsQuery,
  ListTracksQuery,
  StaffPosition,
} from './cohortSchema'

export interface Track {
  trackId: number
  trackName: string
  // Full stack and Mobile development are cohort tracks; English and Life skills are subjects
  isCohortTrack: boolean
}

export interface Cohort {
  cohortId: number
  cohortNumber: number
  // One track per cohort: every trainee in it studies this track
  trackId: number
  trackName: string
  startDate: string
  endDate: string
  status: CohortStatus
  // Everyone who joined, except the ones who dropped
  traineeCount: number
  // The Lead on the cohort's own track, null until one is assigned
  leadTrainer: string | null
  // Present or late out of every record taken, null before the first attendance day
  averageAttendance: number | null
}

export interface CohortStaffMember {
  cohortStaffId: number
  userId: number
  fullName: string
  trackId: number
  trackName: string
  position: StaffPosition
}

export interface CohortTrainee {
  enrollmentId: number
  userId: number
  fullName: string
  email: string
  status: 'Enrolled' | 'InTraining' | 'Graduated' | 'Dropped'
  joinedAt: string
  attendanceRate: number | null
}

export interface StaffCandidate {
  role: string
  isActive: boolean
}

// The pool, or one client inside a transaction
type Database = typeof pool | PoolClient

const trackColumns = `TrackID AS "trackId", TrackName AS "trackName", IsCohortTrack AS "isCohortTrack"`

// Every number is computed here, so the list never goes stale. c is the cohort.
const cohortColumns = `
  c.CohortID AS "cohortId", c.CohortNumber AS "cohortNumber", c.TrackID AS "trackId",
  (SELECT t.TrackName FROM Tracks t WHERE t.TrackID = c.TrackID) AS "trackName",
  c.StartDate::text AS "startDate", c.EndDate::text AS "endDate", c.Status AS "status",
  (SELECT COUNT(*)::int FROM Enrollments e
   WHERE e.CohortID = c.CohortID AND e.Status <> 'Dropped') AS "traineeCount",
  (SELECT u.FullName FROM CohortStaff cs JOIN Users u ON u.UserID = cs.UserID
   WHERE cs.CohortID = c.CohortID AND cs.TrackID = c.TrackID AND cs.Position = 'Lead'
   LIMIT 1) AS "leadTrainer",
  (SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE r.Status IN ('Present', 'Late'))
                / NULLIF(COUNT(*), 0), 0)::int
   FROM AttendanceDays d JOIN AttendanceRecords r ON r.AttendanceDayID = d.AttendanceDayID
   WHERE d.CohortID = c.CohortID) AS "averageAttendance"`

// The same rate as the trainee profile: days since joining, a day with no record counts as absent
const traineeRateSql = `(
  SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE r.Status IN ('Present', 'Late'))
               / NULLIF(COUNT(*), 0), 0)::int
  FROM AttendanceDays d
  LEFT JOIN AttendanceRecords r
    ON r.AttendanceDayID = d.AttendanceDayID AND r.TraineeID = e.TraineeID
  WHERE d.CohortID = e.CohortID AND d.AttendanceDate >= e.JoinedAt
    AND (e.LeftAt IS NULL OR d.AttendanceDate <= e.LeftAt)
)`

export const cohortRepository = {
  // A filter that isn't used is null, and "$1 IS NULL OR ..." makes it always true
  async findTracks(query: ListTracksQuery): Promise<Track[]> {
    const result = await pool.query<Track>(
      `SELECT ${trackColumns} FROM Tracks
       WHERE ($1::text IS NULL OR TrackName ILIKE $1)
       ORDER BY TrackID`,
      [query.search ? likePattern(query.search) : null],
    )
    return result.rows
  },

  async findTrackById(id: number, db: Database = pool): Promise<Track | null> {
    const result = await db.query<Track>(`SELECT ${trackColumns} FROM Tracks WHERE TrackID = $1`, [
      id,
    ])
    return result.rows[0] ?? null
  },

  // trainerId is null for the director and the admin, who see every cohort
  async findCohorts(query: ListCohortsQuery, trainerId: number | null): Promise<Cohort[]> {
    const result = await pool.query<Cohort>(
      `SELECT ${cohortColumns} FROM Cohorts c
       WHERE ($1::cohort_status IS NULL OR c.Status = $1)
         AND ($2::int IS NULL OR EXISTS (
           SELECT 1 FROM CohortStaff cs WHERE cs.CohortID = c.CohortID AND cs.UserID = $2
         ))
         AND ($3::int IS NULL OR c.TrackID = $3)
       ORDER BY c.CohortNumber DESC`,
      [query.status ?? null, trainerId, query.trackId ?? null],
    )
    return result.rows
  },

  async findCohortById(id: number): Promise<Cohort | null> {
    const result = await pool.query<Cohort>(
      `SELECT ${cohortColumns} FROM Cohorts c WHERE c.CohortID = $1`,
      [id],
    )
    return result.rows[0] ?? null
  },

  // Locks the cohort so two people can't change it at the same moment
  async lockCohort(id: number, client: PoolClient): Promise<boolean> {
    const result = await client.query('SELECT 1 FROM Cohorts WHERE CohortID = $1 FOR UPDATE', [id])
    return result.rowCount === 1
  },

  // Locks the cohort and gives its current track, or null when it doesn't exist
  async lockCohortTrack(id: number, client: PoolClient): Promise<number | null> {
    const result = await client.query<{ trackId: number }>(
      `SELECT TrackID AS "trackId" FROM Cohorts WHERE CohortID = $1 FOR UPDATE`,
      [id],
    )
    return result.rows[0]?.trackId ?? null
  },

  // Any enrollment counts, dropped ones too: their track would change with the cohort's
  async hasEnrollments(cohortId: number, client: PoolClient): Promise<boolean> {
    const result = await client.query('SELECT 1 FROM Enrollments WHERE CohortID = $1 LIMIT 1', [
      cohortId,
    ])
    return result.rowCount === 1
  },

  // Staff by track (Full stack first), then Lead, Instructor, Assistant (the enum's order)
  async findCohortStaff(cohortId: number): Promise<CohortStaffMember[]> {
    const result = await pool.query<CohortStaffMember>(
      `SELECT cs.CohortStaffID AS "cohortStaffId", u.UserID AS "userId", u.FullName AS "fullName",
              t.TrackID AS "trackId", t.TrackName AS "trackName", cs.Position AS "position"
       FROM CohortStaff cs
       JOIN Users u ON u.UserID = cs.UserID
       JOIN Tracks t ON t.TrackID = cs.TrackID
       WHERE cs.CohortID = $1
       ORDER BY t.TrackID, cs.Position, u.FullName`,
      [cohortId],
    )
    return result.rows
  },

  async findCohortTrainees(cohortId: number): Promise<CohortTrainee[]> {
    const result = await pool.query<CohortTrainee>(
      `SELECT e.EnrollmentID AS "enrollmentId", u.UserID AS "userId", u.FullName AS "fullName",
              u.Email AS "email", e.Status AS "status", e.JoinedAt::text AS "joinedAt",
              ${traineeRateSql} AS "attendanceRate"
       FROM Enrollments e JOIN Users u ON u.UserID = e.TraineeID
       WHERE e.CohortID = $1
       ORDER BY u.FullName`,
      [cohortId],
    )
    return result.rows
  },

  async createCohort(input: CohortInput): Promise<number> {
    const result = await pool.query<{ cohortId: number }>(
      `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING CohortID AS "cohortId"`,
      [input.cohortNumber, input.trackId, input.startDate, input.endDate, input.status],
    )
    return result.rows[0].cohortId
  },

  async updateCohort(id: number, input: CohortInput, db: Database = pool): Promise<boolean> {
    const result = await db.query(
      `UPDATE Cohorts SET CohortNumber = $2, TrackID = $3, StartDate = $4, EndDate = $5, Status = $6
       WHERE CohortID = $1`,
      [id, input.cohortNumber, input.trackId, input.startDate, input.endDate, input.status],
    )
    return result.rowCount === 1
  },

  async findStaffCandidate(userId: number, client: PoolClient): Promise<StaffCandidate | null> {
    const result = await client.query<StaffCandidate>(
      `SELECT Role AS "role", IsActive AS "isActive" FROM Users WHERE UserID = $1`,
      [userId],
    )
    return result.rows[0] ?? null
  },

  // A second Lead on the same track would make "who is the lead" unclear
  async hasLead(cohortId: number, trackId: number, client: PoolClient): Promise<boolean> {
    const result = await client.query(
      `SELECT 1 FROM CohortStaff WHERE CohortID = $1 AND TrackID = $2 AND Position = 'Lead'`,
      [cohortId, trackId],
    )
    return result.rowCount === 1
  },

  // The same person twice on one cohort and track fails on the UNIQUE key: 409
  async assignStaff(cohortId: number, input: AssignStaffInput, client: PoolClient): Promise<void> {
    await client.query(
      `INSERT INTO CohortStaff (CohortID, TrackID, UserID, Position) VALUES ($1, $2, $3, $4)`,
      [cohortId, input.trackId, input.userId, input.position],
    )
  },

  async removeStaff(cohortId: number, cohortStaffId: number): Promise<boolean> {
    const result = await pool.query(
      `DELETE FROM CohortStaff WHERE CohortStaffID = $1 AND CohortID = $2`,
      [cohortStaffId, cohortId],
    )
    return result.rowCount === 1
  },
}

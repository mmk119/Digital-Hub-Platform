import { pool } from '../../db/database'
import { likePattern } from '../../utils/like'
import type { PoolClient } from 'pg'
import type { UserRole } from '../../middleware/auth'
import type { ListTraineesQuery, UpdateEnrollmentBody } from './traineeSchema'

export interface Trainee {
  userId: number
  fullName: string
  email: string
  phone: string | null
  githubUrl: string | null
  bio: string | null
  skills: string | null
  cvFileName: string | null
  placementStatus: string | null
}

export interface ExistingUser {
  userId: number
  fullName: string
  role: UserRole
  isActive: boolean
}

export interface EnrollmentHistory {
  enrollmentId: number
  cohortId: number
  cohortNumber: number
  status: UpdateEnrollmentBody['status']
  joinedAt: string
  leftAt: string | null
  attendanceRate: number | null
}

export interface TraineeListItem extends EnrollmentHistory {
  userId: number
  fullName: string
  email: string
  // The cohort's track: every trainee in a cohort studies the same track
  trackName: string
}

// Both queries use e for the enrollment and c for the cohort.
const enrollmentColumns = `
  e.EnrollmentID AS "enrollmentId", e.CohortID AS "cohortId",
  c.CohortNumber AS "cohortNumber", e.Status AS "status",
  e.JoinedAt::text AS "joinedAt", e.LeftAt::text AS "leftAt"`

const rateSql = `(
  SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE r.Status IN ('Present', 'Late'))
               / NULLIF(COUNT(*), 0), 2)::float8
  FROM AttendanceDays d
  LEFT JOIN AttendanceRecords r
    ON r.AttendanceDayID = d.AttendanceDayID AND r.TraineeID = e.TraineeID
  WHERE d.CohortID = e.CohortID AND d.AttendanceDate >= e.JoinedAt
    AND (e.LeftAt IS NULL OR d.AttendanceDate <= e.LeftAt)
)`

export const traineeRepository = {
  // The service passes null only for a Director or Admin.
  async findTraineeById(id: number, trainerId: number | null): Promise<Trainee | null> {
    const result = await pool.query<Trainee>(
      `SELECT u.UserID AS "userId", u.FullName AS "fullName", u.Email AS "email",
              p.Phone AS "phone", p.GitHubUrl AS "githubUrl", p.Bio AS "bio",
              p.Skills AS "skills", regexp_replace(p.CvFilePath, '^.*/', '') AS "cvFileName",
              (SELECT pl.Outcome FROM Matches m
               JOIN Placements pl ON pl.MatchID = m.MatchID
               WHERE m.TraineeID = u.UserID
               ORDER BY pl.StartDate DESC, pl.PlacementID DESC LIMIT 1) AS "placementStatus"
       FROM Users u
       LEFT JOIN TraineeProfiles p ON p.UserID = u.UserID
       WHERE u.UserID = $1 AND u.Role = 'Trainee'
         AND ($2::int IS NULL OR EXISTS (
           SELECT 1 FROM Enrollments e JOIN CohortStaff s ON s.CohortID = e.CohortID
           WHERE e.TraineeID = u.UserID AND s.UserID = $2
         ))`,
      [id, trainerId],
    )
    return result.rows[0] ?? null
  },

  async findUserByEmail(client: PoolClient, email: string): Promise<ExistingUser | null> {
    const result = await client.query<ExistingUser>(
      `SELECT UserID AS "userId", FullName AS "fullName", Role AS "role", IsActive AS "isActive"
       FROM Users WHERE Email = $1 FOR UPDATE`,
      [email],
    )
    return result.rows[0] ?? null
  },

  async findActiveEnrollment(client: PoolClient, traineeId: number): Promise<number | null> {
    const result = await client.query<{ enrollmentId: number }>(
      `SELECT EnrollmentID AS "enrollmentId" FROM Enrollments
       WHERE TraineeID = $1 AND Status IN ('Enrolled', 'InTraining') FOR UPDATE`,
      [traineeId],
    )
    return result.rows[0]?.enrollmentId ?? null
  },

  async findCohortForEnrollment(
    client: PoolClient,
    cohortId: number,
  ): Promise<{ status: string; startDate: string; endDate: string } | null> {
    const result = await client.query<{ status: string; startDate: string; endDate: string }>(
      `SELECT Status AS "status", StartDate::text AS "startDate", EndDate::text AS "endDate"
       FROM Cohorts WHERE CohortID = $1`,
      [cohortId],
    )
    return result.rows[0] ?? null
  },

  async hasDroppedEnrollment(client: PoolClient, traineeId: number): Promise<boolean> {
    const result = await client.query<{ result: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM Enrollments WHERE TraineeID = $1 AND Status = 'Dropped'
       ) AS "result"`,
      [traineeId],
    )
    return result.rows[0].result
  },

  async hasEnrollmentInCohort(
    client: PoolClient,
    traineeId: number,
    cohortId: number,
  ): Promise<boolean> {
    const result = await client.query<{ result: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM Enrollments WHERE TraineeID = $1 AND CohortID = $2
       ) AS "result"`,
      [traineeId, cohortId],
    )
    return result.rows[0].result
  },

  async createUser(
    client: PoolClient,
    fullName: string,
    email: string,
    passwordHash: string,
  ): Promise<number> {
    const result = await client.query<{ userId: number }>(
      `INSERT INTO Users (FullName, Email, PasswordHash, Role)
       VALUES ($1, $2, $3, 'Trainee') RETURNING UserID AS "userId"`,
      [fullName, email, passwordHash],
    )
    return result.rows[0].userId
  },

  async createProfile(client: PoolClient, userId: number): Promise<void> {
    await client.query('INSERT INTO TraineeProfiles (UserID) VALUES ($1)', [userId])
  },

  async createEnrollment(
    client: PoolClient,
    traineeId: number,
    cohortId: number,
    joinedAt: string,
  ): Promise<void> {
    await client.query(
      `INSERT INTO Enrollments (TraineeID, CohortID, JoinedAt) VALUES ($1, $2, $3)`,
      [traineeId, cohortId, joinedAt],
    )
  },

  async findEnrollmentHistory(
    traineeId: number,
    trainerId: number | null,
  ): Promise<EnrollmentHistory[]> {
    const result = await pool.query<EnrollmentHistory>(
      `SELECT ${enrollmentColumns}, ${rateSql} AS "attendanceRate"
       FROM Enrollments e JOIN Cohorts c ON c.CohortID = e.CohortID
       WHERE e.TraineeID = $1 AND ($2::int IS NULL OR EXISTS (
         SELECT 1 FROM CohortStaff s WHERE s.CohortID = e.CohortID AND s.UserID = $2
       ))
       ORDER BY e.JoinedAt DESC, e.EnrollmentID DESC`,
      [traineeId, trainerId],
    )
    return result.rows
  },

  async findTrainees(
    query: ListTraineesQuery,
    trainerId: number | null,
  ): Promise<TraineeListItem[]> {
    const result = await pool.query<TraineeListItem>(
      `SELECT * FROM (
         SELECT DISTINCT ON (u.UserID)
                u.UserID AS "userId", u.FullName AS "fullName", u.Email AS "email",
                ${enrollmentColumns}, ${rateSql} AS "attendanceRate",
                (SELECT t.TrackName FROM Tracks t WHERE t.TrackID = c.TrackID) AS "trackName"
         FROM Users u JOIN Enrollments e ON e.TraineeID = u.UserID
         JOIN Cohorts c ON c.CohortID = e.CohortID
         WHERE u.Role = 'Trainee'
           AND ($1::int IS NULL OR e.CohortID = $1)
           AND ($2::text IS NULL OR u.FullName ILIKE $2 OR u.Email ILIKE $2)
           AND ($3::int IS NULL OR EXISTS (
             SELECT 1 FROM CohortStaff s WHERE s.CohortID = e.CohortID AND s.UserID = $3
           ))
         ORDER BY u.UserID,
                  (e.Status IN ('Enrolled', 'InTraining')) DESC,
                  e.JoinedAt DESC, e.EnrollmentID DESC
       ) trainees
       ORDER BY "fullName"`,
      [query.cohortId ?? null, query.search ? likePattern(query.search) : null, trainerId],
    )
    return result.rows
  },

  async updateEnrollment(
    client: PoolClient,
    traineeId: number,
    status: UpdateEnrollmentBody['status'],
  ): Promise<number | null> {
    const result = await client.query<{ enrollmentId: number }>(
      `UPDATE Enrollments
       SET Status = $2::enrollment_status,
           LeftAt = CASE WHEN $2::enrollment_status IN ('Dropped', 'Graduated')
                         THEN GREATEST(CURRENT_DATE, JoinedAt) ELSE NULL END
       WHERE TraineeID = $1 AND Status IN ('Enrolled', 'InTraining')
       RETURNING EnrollmentID AS "enrollmentId"`,
      [traineeId, status],
    )
    return result.rows[0]?.enrollmentId ?? null
  },
}

import { pool } from '../../db/database'
import { likePattern } from '../../utils/like'
import type { PoolClient } from 'pg'
import type { UserRole } from '../../middleware/auth'
import type { ListTraineesQuery, MatchingStatus, UpdateEnrollmentBody } from './traineeSchema'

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
  matchingStatus: MatchingStatus
  // The company for Not accepted, Working, Not kept and Left; null otherwise
  company: string | null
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
  absenceRate: number | null
  // The attendance rate is under min_attendance_rate in Settings
  belowMinimum: boolean
}

export interface TraineeListItem extends EnrollmentHistory {
  userId: number
  fullName: string
  email: string
  // The cohort's track: every trainee in a cohort studies the same track
  trackName: string
  matchingStatus: MatchingStatus
  company: string | null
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

// Absent days out of the days that count: a missing mark counts as absent, excused days are left out
const absenceSql = `(
  SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE r.Status = 'Absent' OR r.Status IS NULL)
               / NULLIF(COUNT(*) FILTER (WHERE r.Status IS DISTINCT FROM 'Excused'), 0), 2)::float8
  FROM AttendanceDays d
  LEFT JOIN AttendanceRecords r
    ON r.AttendanceDayID = d.AttendanceDayID AND r.TraineeID = e.TraineeID
  WHERE d.CohortID = e.CohortID AND d.AttendanceDate >= e.JoinedAt
    AND (e.LeftAt IS NULL OR d.AttendanceDate <= e.LeftAt)
)`

// The tests pass a client inside a transaction they roll back
type Database = typeof pool | PoolClient

const minRateSql = `COALESCE((SELECT SettingValue::numeric FROM Settings
  WHERE SettingKey = 'min_attendance_rate'), 80)`

// One status per trainee (u), most important first: the placement, then a list waiting for the
// company, then a list still being made, then a refusal. One internship each, so one placement.
const matchingJoin = `
  LEFT JOIN LATERAL (
    SELECT pl.Outcome, c2.CompanyName
    FROM Matches m
    JOIN Placements pl ON pl.MatchID = m.MatchID
    JOIN HiringRequests hr ON hr.HiringRequestID = m.HiringRequestID
    JOIN Companies c2 ON c2.CompanyID = hr.CompanyID
    WHERE m.TraineeID = u.UserID
    ORDER BY pl.StartDate DESC, pl.PlacementID DESC
    LIMIT 1
  ) placed ON true
  LEFT JOIN LATERAL (
    SELECT c2.CompanyName
    FROM Matches m
    JOIN HiringRequests hr ON hr.HiringRequestID = m.HiringRequestID
    JOIN Companies c2 ON c2.CompanyID = hr.CompanyID
    WHERE m.TraineeID = u.UserID AND m.Status = 'NotAccepted'
    ORDER BY m.AnsweredAt DESC, m.MatchID DESC
    LIMIT 1
  ) refused ON true
  CROSS JOIN LATERAL (
    SELECT CASE
      WHEN placed.Outcome IN ('InInternship', 'Kept') THEN 'Working'
      WHEN placed.Outcome = 'NotKept' THEN 'NotKept'
      WHEN placed.Outcome = 'Left' THEN 'Left'
      WHEN EXISTS (SELECT 1 FROM Matches m WHERE m.TraineeID = u.UserID AND m.Status = 'Sent')
        THEN 'Waiting'
      WHEN EXISTS (
        SELECT 1 FROM Matches m
        JOIN HiringRequests hr ON hr.HiringRequestID = m.HiringRequestID
        WHERE m.TraineeID = u.UserID AND m.Status = 'Suggested'
          AND hr.Status IN ('Open', 'Matching')
      ) THEN 'OnList'
      WHEN refused.CompanyName IS NOT NULL THEN 'NotAccepted'
      ELSE 'NeverSent'
    END AS status
  ) ms`

const matchingColumns = `ms.status AS "matchingStatus",
  CASE WHEN ms.status IN ('Working', 'NotKept', 'Left') THEN placed.CompanyName
       WHEN ms.status = 'NotAccepted' THEN refused.CompanyName END AS "company"`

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
               ORDER BY pl.StartDate DESC, pl.PlacementID DESC LIMIT 1) AS "placementStatus",
              ${matchingColumns}
       FROM Users u
       LEFT JOIN TraineeProfiles p ON p.UserID = u.UserID
       ${matchingJoin}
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
      `SELECT *, COALESCE("attendanceRate" < ${minRateSql}, false) AS "belowMinimum"
       FROM (
         SELECT ${enrollmentColumns}, ${rateSql} AS "attendanceRate", ${absenceSql} AS "absenceRate"
         FROM Enrollments e JOIN Cohorts c ON c.CohortID = e.CohortID
         WHERE e.TraineeID = $1 AND ($2::int IS NULL OR EXISTS (
           SELECT 1 FROM CohortStaff s WHERE s.CohortID = e.CohortID AND s.UserID = $2
         ))
       ) history
       ORDER BY "joinedAt" DESC, "enrollmentId" DESC`,
      [traineeId, trainerId],
    )
    return result.rows
  },

  // The center's attendance minimum, so the page shows the same number the flags use
  async findMinRate(db: Database = pool): Promise<number> {
    const result = await db.query<{ minRate: number }>(`SELECT ${minRateSql}::float8 AS "minRate"`)
    return result.rows[0].minRate
  },

  async findTrainees(
    query: ListTraineesQuery,
    trainerId: number | null,
    db: Database = pool,
  ): Promise<TraineeListItem[]> {
    const result = await db.query<TraineeListItem>(
      `SELECT *, COALESCE("attendanceRate" < ${minRateSql}, false) AS "belowMinimum"
       FROM (
         SELECT DISTINCT ON (u.UserID)
                u.UserID AS "userId", u.FullName AS "fullName", u.Email AS "email",
                ${enrollmentColumns}, ${rateSql} AS "attendanceRate",
                ${absenceSql} AS "absenceRate",
                (SELECT t.TrackName FROM Tracks t WHERE t.TrackID = c.TrackID) AS "trackName",
                ${matchingColumns}
         FROM Users u JOIN Enrollments e ON e.TraineeID = u.UserID
         JOIN Cohorts c ON c.CohortID = e.CohortID
         ${matchingJoin}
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
       WHERE ($4::text IS NULL OR "matchingStatus" = $4)
         AND ($5::boolean IS NULL OR ("matchingStatus" = 'Working') = $5)
         AND ($6::boolean IS NULL OR COALESCE("attendanceRate" < ${minRateSql}, false) = $6)
       ORDER BY "fullName", "userId"`,
      [
        query.cohortId ?? null,
        query.search ? likePattern(query.search) : null,
        trainerId,
        query.matchingStatus ?? null,
        query.working ?? null,
        query.underMinimum ?? null,
      ],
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

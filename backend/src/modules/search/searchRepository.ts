// Search module: four read only queries, at most 5 rows each.
// The typed text is always a parameter ($1), never glued into the SQL.
// Exact matches come first, then names that start with the text, then the rest by name.

import { pool } from '../../db/database'

const LIMIT = 5

export interface TraineeResult {
  traineeId: number
  fullName: string
  cohortNumber: number | null
  trackName: string | null
}

export interface CohortResult {
  cohortId: number
  cohortNumber: number
  trackName: string
  status: string
}

export interface CompanyResult {
  companyId: number
  companyName: string
  field: string | null
}

export interface HiringRequestResult {
  requestId: number
  roleTitle: string
  companyName: string
  status: string
}

export const searchRepository = {
  // By name or email. A trainer ($4) only finds trainees who were in one of their cohorts.
  async findTrainees(
    text: string,
    pattern: string,
    trainerId: number | null,
  ): Promise<TraineeResult[]> {
    const result = await pool.query<TraineeResult>(
      `SELECT u.UserID AS "traineeId", u.FullName AS "fullName",
              e.CohortNumber AS "cohortNumber", e.TrackName AS "trackName"
       FROM Users u
       LEFT JOIN LATERAL (
         -- the latest cohort of the trainee that this user can see
         SELECT c.CohortNumber, t.TrackName
         FROM Enrollments en
         JOIN Cohorts c ON c.CohortID = en.CohortID
         JOIN Tracks t ON t.TrackID = c.TrackID
         WHERE en.TraineeID = u.UserID
           AND ($3::int IS NULL OR EXISTS (
             SELECT 1 FROM CohortStaff s WHERE s.CohortID = en.CohortID AND s.UserID = $3))
         ORDER BY en.JoinedAt DESC, en.EnrollmentID DESC
         LIMIT 1
       ) e ON TRUE
       WHERE u.Role = 'Trainee'
         AND (u.FullName ILIKE $2 OR u.Email ILIKE $2)
         AND ($3::int IS NULL OR EXISTS (
           SELECT 1 FROM Enrollments en JOIN CohortStaff s ON s.CohortID = en.CohortID
           WHERE en.TraineeID = u.UserID AND s.UserID = $3))
       ORDER BY lower(u.FullName) = lower($1) DESC, u.FullName ILIKE $1 || '%' DESC,
                u.FullName, u.UserID
       LIMIT ${LIMIT}`,
      [text, pattern, trainerId],
    )
    return result.rows
  },

  // By number ("4" or "cohort 4") or by the start of the track name ("full", "mobile").
  // A trainer only finds their own cohorts.
  async findCohorts(
    prefix: string,
    cohortNumber: number | null,
    trainerId: number | null,
  ): Promise<CohortResult[]> {
    const result = await pool.query<CohortResult>(
      `SELECT c.CohortID AS "cohortId", c.CohortNumber AS "cohortNumber",
              t.TrackName AS "trackName", c.Status AS "status"
       FROM Cohorts c
       JOIN Tracks t ON t.TrackID = c.TrackID
       WHERE (c.CohortNumber = $2 OR t.TrackName ILIKE $1)
         AND ($3::int IS NULL OR EXISTS (
           SELECT 1 FROM CohortStaff s WHERE s.CohortID = c.CohortID AND s.UserID = $3))
       ORDER BY c.CohortNumber = $2 DESC, c.CohortNumber DESC
       LIMIT ${LIMIT}`,
      [prefix, cohortNumber, trainerId],
    )
    return result.rows
  },

  // By company name or field
  async findCompanies(text: string, pattern: string): Promise<CompanyResult[]> {
    const result = await pool.query<CompanyResult>(
      `SELECT CompanyID AS "companyId", CompanyName AS "companyName", Field AS "field"
       FROM Companies
       WHERE CompanyName ILIKE $2 OR Field ILIKE $2
       ORDER BY lower(CompanyName) = lower($1) DESC, CompanyName ILIKE $1 || '%' DESC,
                CompanyName
       LIMIT ${LIMIT}`,
      [text, pattern],
    )
    return result.rows
  },

  // By role title or company name, newest first after the exact matches
  async findHiringRequests(text: string, pattern: string): Promise<HiringRequestResult[]> {
    const result = await pool.query<HiringRequestResult>(
      `SELECT hr.HiringRequestID AS "requestId", hr.RoleTitle AS "roleTitle",
              co.CompanyName AS "companyName", hr.Status AS "status"
       FROM HiringRequests hr
       JOIN Companies co ON co.CompanyID = hr.CompanyID
       WHERE hr.RoleTitle ILIKE $2 OR co.CompanyName ILIKE $2
       ORDER BY lower(hr.RoleTitle) = lower($1) DESC, lower(co.CompanyName) = lower($1) DESC,
                hr.HiringRequestID DESC
       LIMIT ${LIMIT}`,
      [text, pattern],
    )
    return result.rows
  },
}

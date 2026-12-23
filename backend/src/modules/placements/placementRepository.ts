import { pool } from '../../db/database'
import type { PlacementOutcome, PlacementOverviewQuery } from './placementSchema'
import type { PoolClient } from 'pg'
type Database = typeof pool | PoolClient

// Information shared by all three board columns.
export type PlacementTrainee = {
  traineeId: number
  traineeName: string
  cohortId: number | null
  cohortNumber: number | null
  trackId: number | null
  trackName: string | null
}

export type NotMatchedTrainee = PlacementTrainee & {
  enrollmentStatus: 'InTraining' | 'Graduated'
}

export type MatchedTrainee = PlacementTrainee & {
  matchId: number
  hiringRequestId: number
  companyId: number
  companyName: string
  roleTitle: string
  sentAt: string
}

export type WorkingTrainee = PlacementTrainee & {
  placementId: number
  matchId: number
  hiringRequestId: number
  companyId: number
  companyName: string
  roleTitle: string
  startDate: string
  endDate: string | null
  outcome: PlacementOutcome
}

export type PlacementOverviewRows = {
  notMatched: NotMatchedTrainee[]
  matched: MatchedTrainee[]
  working: WorkingTrainee[]
}

export type PlacementRecord = {
  placementId: number
  matchId: number
  startDate: string
  endDate: string | null
  outcome: PlacementOutcome
  updatedAt: string
}

// Reuse the same column aliases when reading and updating a placement.
const placementColumns = `
  PlacementID AS "placementId",
  MatchID AS "matchId",
  StartDate::text AS "startDate",
  EndDate::text AS "endDate",
  Outcome AS "outcome",
  UpdatedAt::text AS "updatedAt"
`

// Retrieve all three board columns using a single SQL statement.
export async function findPlacementOverview(
  query: PlacementOverviewQuery,
): Promise<PlacementOverviewRows> {
  const result = await pool.query<PlacementOverviewRows>(
    `
    WITH trainee_context AS (
      SELECT
        u.UserID AS "traineeId",
        u.FullName AS "traineeName",
        e.Status AS "enrollmentStatus",
        c.CohortID AS "cohortId",
        c.CohortNumber AS "cohortNumber",
        t.TrackID AS "trackId",
        t.TrackName AS "trackName"
      FROM Users u
      LEFT JOIN LATERAL (
        SELECT
          en.CohortID,
          en.Status
        FROM Enrollments en
        WHERE en.TraineeID = u.UserID
        ORDER BY en.JoinedAt DESC, en.EnrollmentID DESC
        LIMIT 1
      ) e ON TRUE
      LEFT JOIN Cohorts c
        ON c.CohortID = e.CohortID
      LEFT JOIN Tracks t
        ON t.TrackID = c.TrackID
      WHERE u.Role = 'Trainee'
        AND ($1::int IS NULL OR c.CohortID = $1)
        AND ($2::int IS NULL OR c.TrackID = $2)
    ),

    not_matched AS (
      SELECT
        tc."traineeId",
        tc."traineeName",
        tc."cohortId",
        tc."cohortNumber",
        tc."trackId",
        tc."trackName",
        tc."enrollmentStatus"
      FROM trainee_context tc
      WHERE tc."enrollmentStatus" IN ('InTraining', 'Graduated')
        AND NOT EXISTS (
          SELECT 1
          FROM Matches m
          WHERE m.TraineeID = tc."traineeId"
            AND m.Status IN ('Sent', 'Accepted')
        )
        AND NOT EXISTS (
          SELECT 1
          FROM Placements p
          INNER JOIN Matches m
            ON m.MatchID = p.MatchID
          WHERE m.TraineeID = tc."traineeId"
        )
    ),

    matched AS (
      SELECT
        tc."traineeId",
        tc."traineeName",
        tc."cohortId",
        tc."cohortNumber",
        tc."trackId",
        tc."trackName",
        m.MatchID AS "matchId",
        hr.HiringRequestID AS "hiringRequestId",
        c.CompanyID AS "companyId",
        c.CompanyName AS "companyName",
        hr.RoleTitle AS "roleTitle",
        m.SentAt::text AS "sentAt"
      FROM trainee_context tc
      INNER JOIN Matches m
        ON m.TraineeID = tc."traineeId"
      INNER JOIN HiringRequests hr
        ON hr.HiringRequestID = m.HiringRequestID
      INNER JOIN Companies c
        ON c.CompanyID = hr.CompanyID
      WHERE m.Status = 'Sent'
        AND m.AnsweredAt IS NULL
    ),

    working AS (
      SELECT
        tc."traineeId",
        tc."traineeName",
        tc."cohortId",
        tc."cohortNumber",
        tc."trackId",
        tc."trackName",
        p.PlacementID AS "placementId",
        m.MatchID AS "matchId",
        hr.HiringRequestID AS "hiringRequestId",
        c.CompanyID AS "companyId",
        c.CompanyName AS "companyName",
        hr.RoleTitle AS "roleTitle",
        p.StartDate::text AS "startDate",
        p.EndDate::text AS "endDate",
        p.Outcome AS "outcome"
      FROM trainee_context tc
      INNER JOIN Matches m
        ON m.TraineeID = tc."traineeId"
      INNER JOIN Placements p
        ON p.MatchID = m.MatchID
      INNER JOIN HiringRequests hr
        ON hr.HiringRequestID = m.HiringRequestID
      INNER JOIN Companies c
        ON c.CompanyID = hr.CompanyID
      WHERE p.Outcome IN ('InInternship', 'Kept')
    )

    SELECT
      COALESCE(
        (
          SELECT jsonb_agg(
            to_jsonb(n)
            ORDER BY n."traineeName", n."traineeId"
          )
          FROM not_matched n
        ),
        '[]'::jsonb
      ) AS "notMatched",

      COALESCE(
        (
          SELECT jsonb_agg(
            to_jsonb(m)
            ORDER BY m."traineeName", m."matchId"
          )
          FROM matched m
        ),
        '[]'::jsonb
      ) AS "matched",

      COALESCE(
        (
          SELECT jsonb_agg(
            to_jsonb(w)
            ORDER BY w."traineeName", w."placementId"
          )
          FROM working w
        ),
        '[]'::jsonb
      ) AS "working"
    `,
    [query.cohortId ?? null, query.trackId ?? null],
  )

  return result.rows[0]
}

export async function lockPlacementTrainee(id: number, client: PoolClient): Promise<number | null> {
  const result = await client.query<{ traineeId: number }>(
    `
    SELECT u.UserID AS "traineeId"
    FROM Placements p
    JOIN Matches m ON m.MatchID = p.MatchID
    JOIN Users u ON u.UserID = m.TraineeID
    WHERE p.PlacementID = $1
    FOR UPDATE OF u
    `,
    [id],
  )

  return result.rows[0]?.traineeId ?? null
}

export async function hasOtherActivePlacement(
  traineeId: number,
  placementId: number | null,
  client: PoolClient,
): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    `
    SELECT EXISTS (
      SELECT 1
      FROM Placements p
      JOIN Matches m ON m.MatchID = p.MatchID
      WHERE m.TraineeID = $1
        AND ($2::int IS NULL OR p.PlacementID <> $2)
        AND p.Outcome IN ('InInternship', 'Kept')
    ) AS "exists"
    `,
    [traineeId, placementId],
  )

  return result.rows[0].exists
}

export async function findPlacementById(
  id: number,
  db: Database = pool,
): Promise<PlacementRecord | null> {
  const result = await db.query<PlacementRecord>(
    `
    SELECT ${placementColumns}
    FROM Placements
    WHERE PlacementID = $1
    `,
    [id],
  )

  return result.rows[0] ?? null
}

export async function updatePlacementOutcome(
  id: number,
  outcome: PlacementOutcome,
  endDate: string | null,
  db: Database = pool,
): Promise<PlacementRecord | null> {
  const result = await db.query<PlacementRecord>(
    `
    UPDATE Placements
    SET
      Outcome = $1,
      EndDate = $2,
      UpdatedAt = CURRENT_TIMESTAMP
    WHERE PlacementID = $3
    RETURNING ${placementColumns}
    `,
    [outcome, endDate, id],
  )

  return result.rows[0] ?? null
}
export type SentMatch = {
  matchId: number
  hiringRequestId: number
  traineeId: number
  traineeName: string
  status: 'Sent' | 'Accepted' | 'NotAccepted'
  sentAt: string
  answeredAt: string | null
  placementId: number | null
  startDate: string | null
}

const sentMatchColumns = `
  m.MatchID AS "matchId",
  m.HiringRequestID AS "hiringRequestId",
  m.TraineeID AS "traineeId",
  u.FullName AS "traineeName",
  m.Status AS "status",
  m.SentAt::text AS "sentAt",
  m.AnsweredAt::text AS "answeredAt",
  p.PlacementID AS "placementId",
  p.StartDate::text AS "startDate"
`

export async function hiringRequestExists(id: number): Promise<boolean> {
  const result = await pool.query('SELECT 1 FROM HiringRequests WHERE HiringRequestID = $1', [id])
  return result.rowCount !== 0
}

export async function findSentMatches(id: number): Promise<SentMatch[]> {
  const result = await pool.query<SentMatch>(
    `SELECT ${sentMatchColumns}
     FROM Matches m
     JOIN Users u ON u.UserID = m.TraineeID
     LEFT JOIN Placements p ON p.MatchID = m.MatchID
     WHERE m.HiringRequestID = $1 AND m.Status IN ('Sent', 'Accepted', 'NotAccepted')
     ORDER BY u.FullName, m.MatchID`,
    [id],
  )
  return result.rows
}

export async function findAnswerTarget(id: number, client: PoolClient) {
  const result = await client.query<{ hiringRequestId: number; traineeId: number }>(
    'SELECT HiringRequestID AS "hiringRequestId", TraineeID AS "traineeId" FROM Matches WHERE MatchID = $1',
    [id],
  )
  return result.rows[0] ?? null
}

// Keep the same request-first lock order as matching edits; lock the trainee before checking placements.
export async function lockAnswerRequest(id: number, client: PoolClient) {
  const result = await client.query<{
    status: 'Open' | 'Matching' | 'Sent' | 'Closed' | 'Cancelled'
  }>('SELECT Status AS "status" FROM HiringRequests WHERE HiringRequestID = $1 FOR UPDATE', [id])
  return result.rows[0]?.status ?? null
}

export async function lockAnswerTrainee(id: number, client: PoolClient): Promise<void> {
  await client.query('SELECT UserID FROM Users WHERE UserID = $1 FOR UPDATE', [id])
}

export async function lockAnswerMatch(id: number, client: PoolClient) {
  const result = await client.query<{ status: string }>(
    'SELECT Status AS "status" FROM Matches WHERE MatchID = $1 FOR UPDATE',
    [id],
  )
  return result.rows[0] ?? null
}

export async function hasPlacementHistory(traineeId: number, client: PoolClient): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM Placements p JOIN Matches m ON m.MatchID = p.MatchID
       WHERE m.TraineeID = $1
     ) AS "exists"`,
    [traineeId],
  )
  return result.rows[0].exists
}

export async function recordMatchAnswer(
  id: number,
  answer: 'Accepted' | 'NotAccepted',
  client: PoolClient,
) {
  await client.query(
    'UPDATE Matches SET Status = $2, AnsweredAt = CURRENT_TIMESTAMP WHERE MatchID = $1',
    [id, answer],
  )
}

export async function createAcceptedPlacement(
  matchId: number,
  startDate: string,
  client: PoolClient,
) {
  const result = await client.query<PlacementRecord>(
    `INSERT INTO Placements (MatchID, StartDate, Outcome)
     VALUES ($1, $2, 'InInternship')
     RETURNING ${placementColumns}`,
    [matchId, startDate],
  )
  return result.rows[0]
}

export async function closeAnsweredRequest(id: number, client: PoolClient): Promise<void> {
  await client.query(
    `UPDATE HiringRequests hr SET Status = 'Closed'
     WHERE hr.HiringRequestID = $1 AND hr.Status = 'Sent'
       AND NOT EXISTS (SELECT 1 FROM Matches m WHERE m.HiringRequestID = hr.HiringRequestID AND m.Status = 'Sent')`,
    [id],
  )
}

export async function findAnsweredMatch(id: number, client: PoolClient): Promise<SentMatch> {
  const result = await client.query<SentMatch>(
    `SELECT ${sentMatchColumns}
     FROM Matches m JOIN Users u ON u.UserID = m.TraineeID
     LEFT JOIN Placements p ON p.MatchID = m.MatchID
     WHERE m.MatchID = $1`,
    [id],
  )
  return result.rows[0]
}

export type TraineeHome = {
  fullName: string
  cohortName: string | null
  today: {
    status: 'Present' | 'Late' | 'Absent' | 'Excused'
    mode: 'Onsite' | 'Remote'
  } | null
  rate: number | null
  minRate: number
  pendingAbsenceRequests: number
  placement: {
    stage: 'NotMatched' | 'Matched' | 'Working' | 'Finished'
    companyName: string | null
  }
}

// All parts are read in one snapshot and are scoped to the signed-in trainee.
// Use the latest enrollment, as on the placement board. Count recorded days
// within that enrollment (including both boundaries), like the register.
export async function findTraineeHome(traineeId: number): Promise<TraineeHome | null> {
  const result = await pool.query<TraineeHome>(
    `
    WITH latest_enrollment AS (
      SELECT e.CohortID, e.JoinedAt, e.LeftAt
      FROM Enrollments e
      WHERE e.TraineeID = $1
      ORDER BY e.JoinedAt DESC, e.EnrollmentID DESC
      LIMIT 1
    ),
    current_day AS (
      SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Beirut')::date AS today
    ),
    days AS (
      SELECT d.AttendanceDate, d.Mode, COALESCE(r.Status, 'Absent') AS Status
      FROM latest_enrollment e
      JOIN AttendanceDays d ON d.CohortID = e.CohortID
        AND d.AttendanceDate >= e.JoinedAt
        AND (e.LeftAt IS NULL OR d.AttendanceDate <= e.LeftAt)
      LEFT JOIN AttendanceRecords r ON r.AttendanceDayID = d.AttendanceDayID
        AND r.TraineeID = $1
      WHERE d.AttendanceDate <= (SELECT today FROM current_day)
    ),
    placement_candidates AS (
      SELECT c.CompanyName,
        CASE
          WHEN p.Outcome IN ('InInternship', 'Kept') THEN 'Working'
          WHEN m.Status = 'Sent' AND m.AnsweredAt IS NULL THEN 'Matched'
          ELSE 'Finished'
        END AS stage,
        CASE
          WHEN p.Outcome IN ('InInternship', 'Kept') THEN 1
          WHEN m.Status = 'Sent' AND m.AnsweredAt IS NULL THEN 2
          ELSE 3
        END AS priority,
        COALESCE(p.StartDate, m.SentAt::date) AS relevant_date,
        m.MatchID
      FROM Matches m
      JOIN HiringRequests hr ON hr.HiringRequestID = m.HiringRequestID
      JOIN Companies c ON c.CompanyID = hr.CompanyID
      LEFT JOIN Placements p ON p.MatchID = m.MatchID
      WHERE m.TraineeID = $1
        AND (p.PlacementID IS NOT NULL OR (m.Status = 'Sent' AND m.AnsweredAt IS NULL))
    )
    SELECT u.FullName AS "fullName",
      'Cohort ' || c.CohortNumber AS "cohortName",
      (SELECT jsonb_build_object('status', d.Status, 'mode', d.Mode)
       FROM days d WHERE d.AttendanceDate = (SELECT today FROM current_day)) AS today,
      (SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE Status IN ('Present', 'Late'))
                    / NULLIF(COUNT(*), 0), 1)::float8 FROM days) AS rate,
      COALESCE((SELECT SettingValue::float8 FROM Settings
                WHERE SettingKey = 'min_attendance_rate'), 80) AS "minRate",
      (SELECT COUNT(*)::int FROM AbsenceRequests a
       WHERE a.TraineeID = $1 AND a.Status = 'Pending') AS "pendingAbsenceRequests",
      COALESCE(
        (SELECT jsonb_build_object('stage', stage, 'companyName', CompanyName)
         FROM placement_candidates
         ORDER BY priority, relevant_date DESC NULLS LAST, MatchID DESC LIMIT 1),
        jsonb_build_object('stage', 'NotMatched', 'companyName', NULL)
      ) AS placement
    FROM Users u
    LEFT JOIN latest_enrollment e ON TRUE
    LEFT JOIN Cohorts c ON c.CohortID = e.CohortID
    WHERE u.UserID = $1 AND u.Role = 'Trainee'
    `,
    [traineeId],
  )
  return result.rows[0] ?? null
}

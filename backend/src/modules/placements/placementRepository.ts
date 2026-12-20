import { pool } from '../../db/database'
import type { PlacementOutcome, PlacementOverviewQuery } from './placementSchema'
import type { PoolClient } from 'pg'
type Database = typeof pool | PoolClient

export type PlacementTrack = {
  trackId: number
  trackName: string
}

// Information shared by all three board columns.
export type PlacementTrainee = {
  traineeId: number
  traineeName: string
  cohortId: number | null
  cohortNumber: number | null
  tracks: PlacementTrack[]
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
        COALESCE(
          (
            SELECT jsonb_agg(
              jsonb_build_object(
                'trackId', t.TrackID,
                'trackName', t.TrackName
              )
              ORDER BY t.TrackID
            )
            FROM Tracks t
            WHERE EXISTS (
              SELECT 1
              FROM CohortStaff cs
              WHERE cs.CohortID = c.CohortID
                AND cs.TrackID = t.TrackID
            )
          ),
          '[]'::jsonb
        ) AS "tracks"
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
      WHERE u.Role = 'Trainee'
        AND ($1::int IS NULL OR c.CohortID = $1)
        AND (
          $2::int IS NULL
          OR EXISTS (
            SELECT 1
            FROM CohortStaff cs
            WHERE cs.CohortID = c.CohortID
              AND cs.TrackID = $2
          )
        )
    ),

    not_matched AS (
      SELECT
        tc."traineeId",
        tc."traineeName",
        tc."cohortId",
        tc."cohortNumber",
        tc."tracks",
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
        tc."tracks",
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
        tc."tracks",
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
  placementId: number,
  client: PoolClient,
): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    `
    SELECT EXISTS (
      SELECT 1
      FROM Placements p
      JOIN Matches m ON m.MatchID = p.MatchID
      WHERE m.TraineeID = $1
        AND p.PlacementID <> $2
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

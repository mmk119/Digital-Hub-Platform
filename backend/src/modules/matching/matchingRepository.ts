// Matching module repository: the SQL for hiring requests, candidates and matches, nothing else.
// Values always go in as $1, $2... never glued into the SQL text.

import type { PoolClient } from 'pg'
import { pool } from '../../db/database'
import type { Candidate, PriorityGroup, ScoredCandidate } from './matchingRules'

export type HiringStatus = 'Open' | 'Matching' | 'Sent' | 'Closed' | 'Cancelled'
export type MatchStatus = 'Suggested' | 'Removed' | 'Sent' | 'Accepted' | 'NotAccepted'

export interface MatchingRequest {
  hiringRequestId: number
  companyName: string
  companyField: string | null
  roleTitle: string
  developersNeeded: number
  deadline: string | null
  status: HiringStatus
  jdText: string | null
  createdAt: string
}

export interface MatchRow {
  matchId: number
  traineeId: number
  fullName: string
  cohortNumber: number | null
  trackName: string | null
  source: 'AI' | 'Lead'
  status: MatchStatus
  aiScore: number | null
  aiReason: string | null
  group: PriorityGroup
  waitingFor: string | null
  attendanceRate: number | null
  averageGrade: number | null
  sentAt: string | null
  answeredAt: string | null
  createdAt: string
  // The profile's skills as typed, ex: "React, Node.js, SQL"
  skillsText: string | null
}

// The pool, or one client inside a transaction
type Database = typeof pool | PoolClient

// Each trainee's latest enrollment: their cohort, and so their track
const latestEnrollment = `
  SELECT DISTINCT ON (e.TraineeID) e.TraineeID, e.CohortID, e.Status, e.JoinedAt, e.LeftAt
  FROM Enrollments e
  ORDER BY e.TraineeID, e.JoinedAt DESC, e.EnrollmentID DESC`

// Facts about trainee u (latest enrollment l) that the ranking needs. $1 is the hiring request:
// a match on this request never counts as "sent before" or "waiting elsewhere".
const traineeFacts = `
  CASE
    WHEN waiting.CompanyName IS NOT NULL THEN 'C'
    WHEN EXISTS (
      SELECT 1 FROM Matches sent
      WHERE sent.TraineeID = u.UserID AND sent.HiringRequestID <> $1 AND sent.SentAt IS NOT NULL
    ) THEN 'B'
    ELSE 'A'
  END AS "group",
  waiting.CompanyName AS "waitingFor",
  (SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE r.Status IN ('Present', 'Late'))
                / NULLIF(COUNT(*), 0), 0)::int
   FROM AttendanceDays d
   LEFT JOIN AttendanceRecords r
     ON r.AttendanceDayID = d.AttendanceDayID AND r.TraineeID = u.UserID
   WHERE d.CohortID = l.CohortID AND d.AttendanceDate >= l.JoinedAt
     AND (l.LeftAt IS NULL OR d.AttendanceDate <= l.LeftAt)) AS "attendanceRate",
  (SELECT ROUND(AVG(100.0 * ar.Grade / a.MaxGrade), 0)::int
   FROM AssignmentResults ar JOIN Assignments a ON a.AssignmentID = ar.AssignmentID
   WHERE ar.TraineeID = u.UserID AND ar.Grade IS NOT NULL) AS "averageGrade"`

// The company a trainee was sent to and hasn't answered yet, on another request
const waitingJoin = `
  LEFT JOIN LATERAL (
    SELECT co.CompanyName
    FROM Matches w
    JOIN HiringRequests hr ON hr.HiringRequestID = w.HiringRequestID
    JOIN Companies co ON co.CompanyID = hr.CompanyID
    WHERE w.TraineeID = u.UserID AND w.HiringRequestID <> $1 AND w.Status = 'Sent'
    ORDER BY w.SentAt DESC
    LIMIT 1
  ) waiting ON TRUE`

const requestColumns = `
  hr.HiringRequestID AS "hiringRequestId", co.CompanyName AS "companyName",
  co.Field AS "companyField", hr.RoleTitle AS "roleTitle",
  hr.DevelopersNeeded AS "developersNeeded", hr.Deadline::text AS "deadline",
  hr.Status AS "status", hr.JdText AS "jdText", hr.CreatedAt::text AS "createdAt"`

export const matchingRepository = {
  async findRequest(id: number): Promise<MatchingRequest | null> {
    const result = await pool.query<MatchingRequest>(
      `SELECT ${requestColumns}
       FROM HiringRequests hr JOIN Companies co ON co.CompanyID = hr.CompanyID
       WHERE hr.HiringRequestID = $1`,
      [id],
    )
    return result.rows[0] ?? null
  },

  // Locks the request while its suggestions are replaced, and gives its status now
  async lockRequestStatus(id: number, client: PoolClient): Promise<HiringStatus | null> {
    const result = await client.query<{ status: HiringStatus }>(
      'SELECT Status AS "status" FROM HiringRequests WHERE HiringRequestID = $1 FOR UPDATE',
      [id],
    )
    return result.rows[0]?.status ?? null
  },

  // Who can be matched: active, in training or graduated, never had a placement,
  // and not on this request already (old AI suggestions are scored again on a new run)
  async findCandidates(requestId: number): Promise<Candidate[]> {
    const result = await pool.query<Candidate>(
      `SELECT u.UserID AS "traineeId", u.FullName AS "fullName", u.Email AS "email",
              tp.Phone AS "phone", tp.Skills AS "skills", tp.Bio AS "bio", tp.CvText AS "cvText",
              t.TrackName AS "trackName", l.Status AS "enrollmentStatus",
              ${traineeFacts}
       FROM Users u
       JOIN (${latestEnrollment}) l ON l.TraineeID = u.UserID
       JOIN Cohorts c ON c.CohortID = l.CohortID
       JOIN Tracks t ON t.TrackID = c.TrackID
       LEFT JOIN TraineeProfiles tp ON tp.UserID = u.UserID
       ${waitingJoin}
       WHERE u.Role = 'Trainee' AND u.IsActive
         AND l.Status IN ('InTraining', 'Graduated')
         AND NOT EXISTS (
           SELECT 1 FROM Placements p JOIN Matches pm ON pm.MatchID = p.MatchID
           WHERE pm.TraineeID = u.UserID
         )
         AND NOT EXISTS (
           SELECT 1 FROM Matches here
           WHERE here.HiringRequestID = $1 AND here.TraineeID = u.UserID
             AND NOT (here.Source = 'AI' AND here.Status = 'Suggested')
         )`,
      [requestId],
    )
    return result.rows
  },

  // A new run replaces the old AI suggestions; trainees the lead added or removed stay
  async replaceSuggestions(
    requestId: number,
    scored: ScoredCandidate[],
    addedBy: number,
    client: PoolClient,
  ): Promise<void> {
    await client.query(
      `DELETE FROM Matches WHERE HiringRequestID = $1 AND Source = 'AI' AND Status = 'Suggested'`,
      [requestId],
    )

    if (scored.length === 0) {
      return
    }

    // One INSERT for the whole list. A trainee the lead added meanwhile keeps their row.
    await client.query(
      `INSERT INTO Matches (HiringRequestID, TraineeID, Source, AiScore, AiReason, AddedBy, Status)
       SELECT $1, list.traineeId, 'AI', list.score, list.reason, $2, 'Suggested'
       FROM UNNEST($3::int[], $4::int[], $5::text[]) AS list(traineeId, score, reason)
       ON CONFLICT (HiringRequestID, TraineeID) DO NOTHING`,
      [
        requestId,
        addedBy,
        scored.map((item) => item.traineeId),
        scored.map((item) => item.score),
        scored.map((item) => item.reason),
      ],
    )

    await client.query(
      `UPDATE HiringRequests SET Status = 'Matching'
       WHERE HiringRequestID = $1 AND Status IN ('Open', 'Matching')`,
      [requestId],
    )
  },

  // Every match on the request with the live facts the ranking needs. The service sorts them.
  async findMatches(requestId: number, db: Database = pool): Promise<MatchRow[]> {
    const result = await db.query<MatchRow>(
      `SELECT m.MatchID AS "matchId", u.UserID AS "traineeId", u.FullName AS "fullName",
              c.CohortNumber AS "cohortNumber", t.TrackName AS "trackName",
              m.Source AS "source", m.Status AS "status",
              m.AiScore AS "aiScore", m.AiReason AS "aiReason",
              m.SentAt::text AS "sentAt", m.AnsweredAt::text AS "answeredAt",
              m.CreatedAt::text AS "createdAt", tp.Skills AS "skillsText",
              ${traineeFacts}
       FROM Matches m
       JOIN Users u ON u.UserID = m.TraineeID
       LEFT JOIN TraineeProfiles tp ON tp.UserID = u.UserID
       LEFT JOIN (${latestEnrollment}) l ON l.TraineeID = u.UserID
       LEFT JOIN Cohorts c ON c.CohortID = l.CohortID
       LEFT JOIN Tracks t ON t.TrackID = c.TrackID
       ${waitingJoin}
       WHERE m.HiringRequestID = $1`,
      [requestId],
    )
    return result.rows
  },
}

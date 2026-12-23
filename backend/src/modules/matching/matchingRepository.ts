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

// A trainee the lead can add from the search box (SCRUM-35): the facts a short card needs
export interface AddableRow {
  traineeId: number
  fullName: string
  cohortId: number
  cohortNumber: number | null
  trackName: string | null
  group: PriorityGroup
  waitingFor: string | null
  attendanceRate: number | null
  averageGrade: number | null
  skillsText: string | null
}

// Why a trainee can or can't be added, read inside the add transaction
export interface TraineeMatchState {
  role: string
  isActive: boolean
  enrollmentStatus: string | null
  hadPlacement: boolean
}

// What the CV panel shows for one trainee
export interface TraineeProfileRow {
  traineeId: number
  fullName: string
  email: string
  phone: string | null
  githubUrl: string | null
  bio: string | null
  skillsText: string | null
  cvText: string | null
  hasCvFile: boolean
  cohortNumber: number | null
  trackName: string | null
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

// Who can be matched at all, the same rule for the AI and for the lead: an active trainee,
// in training or graduated (latest enrollment l), who never had a placement
const matchable = `
  u.Role = 'Trainee' AND u.IsActive
  AND l.Status IN ('InTraining', 'Graduated')
  AND NOT EXISTS (
    SELECT 1 FROM Placements p JOIN Matches pm ON pm.MatchID = p.MatchID
    WHERE pm.TraineeID = u.UserID
  )`

// The most CV text the panel gets: a long CV is still readable, a huge one can't slow the page
const MAX_CV_TEXT = 20000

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
       WHERE ${matchable}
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
  // Every matchable trainee who is not on this request in any way. The service filters (search,
  // cohort, skill, attendance, never sent) and ranks them: the list is small (one academy), and the
  // cohort choices of the panel need the whole list, not only the filtered one.
  async findAddable(requestId: number): Promise<AddableRow[]> {
    const result = await pool.query<AddableRow>(
      `SELECT u.UserID AS "traineeId", u.FullName AS "fullName",
              c.CohortID AS "cohortId", c.CohortNumber AS "cohortNumber",
              t.TrackName AS "trackName", tp.Skills AS "skillsText",
              ${traineeFacts}
       FROM Users u
       JOIN (${latestEnrollment}) l ON l.TraineeID = u.UserID
       JOIN Cohorts c ON c.CohortID = l.CohortID
       JOIN Tracks t ON t.TrackID = c.TrackID
       LEFT JOIN TraineeProfiles tp ON tp.UserID = u.UserID
       ${waitingJoin}
       WHERE ${matchable}
         AND NOT EXISTS (
           SELECT 1 FROM Matches here
           WHERE here.HiringRequestID = $1 AND here.TraineeID = u.UserID
         )`,
      [requestId],
    )
    return result.rows
  },

  // null when there is no such user
  async findTraineeState(traineeId: number, client: PoolClient): Promise<TraineeMatchState | null> {
    const result = await client.query<TraineeMatchState>(
      `SELECT u.Role AS "role", u.IsActive AS "isActive", l.Status AS "enrollmentStatus",
              EXISTS (
                SELECT 1 FROM Placements p JOIN Matches pm ON pm.MatchID = p.MatchID
                WHERE pm.TraineeID = u.UserID
              ) AS "hadPlacement"
       FROM Users u
       LEFT JOIN (${latestEnrollment}) l ON l.TraineeID = u.UserID
       WHERE u.UserID = $1`,
      [traineeId],
    )
    return result.rows[0] ?? null
  },

  // The new match's id, or null when the trainee is already on this request
  async insertLeadMatch(
    requestId: number,
    traineeId: number,
    addedBy: number,
    client: PoolClient,
  ): Promise<number | null> {
    const result = await client.query<{ matchId: number }>(
      `INSERT INTO Matches (HiringRequestID, TraineeID, Source, AddedBy, Status)
       VALUES ($1, $2, 'Lead', $3, 'Suggested')
       ON CONFLICT (HiringRequestID, TraineeID) DO NOTHING
       RETURNING MatchID AS "matchId"`,
      [requestId, traineeId, addedBy],
    )
    return result.rows[0]?.matchId ?? null
  },

  // The status of the trainee's row on this request, to explain a duplicate
  async findStatusOnRequest(
    requestId: number,
    traineeId: number,
    client: PoolClient,
  ): Promise<MatchStatus | null> {
    const result = await client.query<{ status: MatchStatus }>(
      'SELECT Status AS "status" FROM Matches WHERE HiringRequestID = $1 AND TraineeID = $2',
      [requestId, traineeId],
    )
    return result.rows[0]?.status ?? null
  },

  // The lead started working on the list, so an Open request becomes Matching
  async markMatching(requestId: number, client: PoolClient): Promise<void> {
    await client.query(
      `UPDATE HiringRequests SET Status = 'Matching' WHERE HiringRequestID = $1 AND Status = 'Open'`,
      [requestId],
    )
  },

  // Which request a match is on, read before locking so the locks go request first, then match
  async findMatchRequestId(matchId: number): Promise<number | null> {
    const result = await pool.query<{ requestId: number }>(
      'SELECT HiringRequestID AS "requestId" FROM Matches WHERE MatchID = $1',
      [matchId],
    )
    return result.rows[0]?.requestId ?? null
  },

  async lockMatch(
    matchId: number,
    client: PoolClient,
  ): Promise<{ requestId: number; status: MatchStatus } | null> {
    const result = await client.query<{ requestId: number; status: MatchStatus }>(
      `SELECT HiringRequestID AS "requestId", Status AS "status"
       FROM Matches WHERE MatchID = $1 FOR UPDATE`,
      [matchId],
    )
    return result.rows[0] ?? null
  },

  async setMatchStatus(
    matchId: number,
    status: 'Removed' | 'Suggested',
    client: PoolClient,
  ): Promise<void> {
    await client.query('UPDATE Matches SET Status = $2 WHERE MatchID = $1', [matchId, status])
  },

  // The profile and CV text of one trainee, for the panel next to the list
  async findProfile(traineeId: number): Promise<TraineeProfileRow | null> {
    const result = await pool.query<TraineeProfileRow>(
      `SELECT u.UserID AS "traineeId", u.FullName AS "fullName", u.Email AS "email",
              tp.Phone AS "phone", tp.GitHubUrl AS "githubUrl", tp.Bio AS "bio",
              tp.Skills AS "skillsText", LEFT(tp.CvText, ${MAX_CV_TEXT}) AS "cvText",
              tp.CvFilePath IS NOT NULL AS "hasCvFile",
              c.CohortNumber AS "cohortNumber", t.TrackName AS "trackName"
       FROM Users u
       LEFT JOIN TraineeProfiles tp ON tp.UserID = u.UserID
       LEFT JOIN (${latestEnrollment}) l ON l.TraineeID = u.UserID
       LEFT JOIN Cohorts c ON c.CohortID = l.CohortID
       LEFT JOIN Tracks t ON t.TrackID = c.TrackID
       WHERE u.UserID = $1 AND u.Role = 'Trainee'`,
      [traineeId],
    )
    return result.rows[0] ?? null
  },

  // The stored CV file of a trainee, for the lead's PDF link (null when there is no such trainee)
  async findCvFile(traineeId: number): Promise<{ fullName: string; path: string | null } | null> {
    const result = await pool.query<{ fullName: string; path: string | null }>(
      `SELECT u.FullName AS "fullName", tp.CvFilePath AS "path"
       FROM Users u
       LEFT JOIN TraineeProfiles tp ON tp.UserID = u.UserID
       WHERE u.UserID = $1 AND u.Role = 'Trainee'`,
      [traineeId],
    )
    return result.rows[0] ?? null
  },

  // SCRUM-36: the Suggested trainees of this request, their Users rows locked FOR SHARE (in id
  // order, so two sends never wait on each other in a circle). A placement locks the same row
  // FOR UPDATE and turning an account off updates it, so neither can change them until we commit.
  async lockSuggestedTrainees(requestId: number, client: PoolClient): Promise<number[]> {
    const result = await client.query<{ traineeId: number }>(
      `SELECT u.UserID AS "traineeId"
       FROM Users u
       JOIN Matches m ON m.TraineeID = u.UserID
       WHERE m.HiringRequestID = $1 AND m.Status = 'Suggested'
       ORDER BY u.UserID
       FOR SHARE OF u`,
      [requestId],
    )
    return result.rows.map((row) => row.traineeId)
  },

  // Their enrollments too, so nobody drops or ends them while the list is being sent
  async lockEnrollments(traineeIds: number[], client: PoolClient): Promise<void> {
    await client.query(
      `SELECT EnrollmentID FROM Enrollments
       WHERE TraineeID = ANY($1::int[])
       ORDER BY EnrollmentID
       FOR SHARE`,
      [traineeIds],
    )
  },

  // SCRUM-36: Suggested trainees who can't be matched any more (an internship since, or they
  // left), so the list is never sent with them. Names only, for the message.
  async findStaleSuggestions(requestId: number, client: PoolClient): Promise<string[]> {
    const result = await client.query<{ fullName: string }>(
      `SELECT u.FullName AS "fullName"
       FROM Matches m
       JOIN Users u ON u.UserID = m.TraineeID
       LEFT JOIN (${latestEnrollment}) l ON l.TraineeID = u.UserID
       WHERE m.HiringRequestID = $1 AND m.Status = 'Suggested'
         AND NOT COALESCE((${matchable}), false)
       ORDER BY u.FullName`,
      [requestId],
    )
    return result.rows.map((row) => row.fullName)
  },

  // Every Suggested trainee becomes Sent now; Removed ones stay with the lead. How many were sent.
  async sendSuggestions(requestId: number, client: PoolClient): Promise<number> {
    const result = await client.query(
      `UPDATE Matches SET Status = 'Sent', SentAt = CURRENT_TIMESTAMP
       WHERE HiringRequestID = $1 AND Status = 'Suggested'`,
      [requestId],
    )
    return result.rowCount ?? 0
  },

  async markSent(requestId: number, client: PoolClient): Promise<void> {
    await client.query(`UPDATE HiringRequests SET Status = 'Sent' WHERE HiringRequestID = $1`, [
      requestId,
    ])
  },
}

// Overview module: read only queries for the director's and the admin's first page.
// Every number is counted here from the tables the other modules fill, never stored.
// Each query takes the pool or one client, so the service can read them all in one snapshot.
import type { PoolClient } from 'pg'
import { pool } from '../../db/database'

type Database = typeof pool | PoolClient

// The longest list each part sends; its total still counts every row
export const OVERVIEW_LIST_LIMIT = 5

// Today in Beirut, where the trainers take attendance
const beirutToday = "(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Beirut')::date"

// The day a query counts for: today in Beirut, or the date a test passes as parameter n
const dayParam = (n: number) => `COALESCE($${n}::date, ${beirutToday})`

// The trainees of cohort c who are in it now
const activeEnrollment = `e.CohortID = c.CohortID AND e.Status IN ('Enrolled', 'InTraining')`

// One rule for every attendance number on this page: a trainee counts on a day when they were
// enrolled in the cohort that day (joined on or before it, not left before it), and a day with no
// mark for them counts as absent. The rate, today's card and the week bars all follow it.
const enrolledOn = (day: string) =>
  `e.CohortID = c.CohortID AND e.JoinedAt <= ${day} AND (e.LeftAt IS NULL OR e.LeftAt >= ${day})`

// The same rate as the trainee profile, with the rule above
const rateSql = `(
  SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE r.Status IN ('Present', 'Late'))
               / NULLIF(COUNT(*), 0), 1)
  FROM AttendanceDays d
  LEFT JOIN AttendanceRecords r
    ON r.AttendanceDayID = d.AttendanceDayID AND r.TraineeID = e.TraineeID
  WHERE d.CohortID = e.CohortID AND d.AttendanceDate >= e.JoinedAt
    AND (e.LeftAt IS NULL OR d.AttendanceDate <= e.LeftAt)
)`

export type WeekDay = {
  date: string
  // null until a trainer takes attendance that day
  presentOrLate: number | null
  total: number | null
}

export type TrainingCohort = {
  cohortId: number
  cohortNumber: number
  trackName: string
  traineeCount: number
  week: WeekDay[]
}

export type TodayCounts = {
  date: string
  presentOrLate: number
  absent: number
  excused: number
  total: number
  notTakenCohorts: number[]
}

export type CohortRow = {
  cohortId: number
  cohortNumber: number
  trackName: string
  status: 'Upcoming' | 'InTraining' | 'Closed'
  startDate: string
  endDate: string
  traineeCount: number
}

export type LowAttendanceTrainee = {
  traineeId: number
  fullName: string
  cohortId: number
  cohortNumber: number
  rate: number
}

export type PendingAbsenceRequest = {
  absenceRequestId: number
  traineeId: number
  fullName: string
  startDate: string
  endDate: string
}

export type WaitingHiringRequest = {
  hiringRequestId: number
  companyName: string
  roleTitle: string
  developersNeeded: number
  status: 'Open' | 'Matching'
}

export type RecentPlacement = {
  placementId: number
  traineeId: number
  fullName: string
  companyName: string
  startDate: string
  outcome: 'InInternship' | 'Kept' | 'NotKept' | 'Left'
}

export type Counted<T> = { total: number; items: T[] }

export const overviewRepository = {
  // Cohorts in training with their trainees and Monday to Friday of the week of the day
  async findTrainingCohorts(db: Database = pool, day?: string): Promise<TrainingCohort[]> {
    const result = await db.query<TrainingCohort>(
      `WITH week AS (
         SELECT day::date AS day
         FROM generate_series(date_trunc('week', ${dayParam(1)}),
                              date_trunc('week', ${dayParam(1)}) + INTERVAL '4 days',
                              INTERVAL '1 day') AS day
       )
       SELECT c.CohortID AS "cohortId", c.CohortNumber AS "cohortNumber", t.TrackName AS "trackName",
         (SELECT COUNT(*)::int FROM Enrollments e WHERE ${activeEnrollment}) AS "traineeCount",
         (SELECT jsonb_agg(jsonb_build_object(
             'date', w.day::text,
             'presentOrLate', CASE WHEN ad.AttendanceDayID IS NOT NULL THEN (
               SELECT COUNT(*) FROM Enrollments e
               JOIN AttendanceRecords r
                 ON r.AttendanceDayID = ad.AttendanceDayID AND r.TraineeID = e.TraineeID
               WHERE ${enrolledOn('w.day')} AND r.Status IN ('Present', 'Late')) END,
             'total', CASE WHEN ad.AttendanceDayID IS NOT NULL THEN (
               SELECT COUNT(*) FROM Enrollments e WHERE ${enrolledOn('w.day')}) END
           ) ORDER BY w.day)
          FROM week w
          LEFT JOIN AttendanceDays ad ON ad.CohortID = c.CohortID AND ad.AttendanceDate = w.day
         ) AS "week"
       FROM Cohorts c JOIN Tracks t ON t.TrackID = c.TrackID
       WHERE c.Status = 'InTraining'
       ORDER BY c.StartDate, c.CohortNumber`,
      [day ?? null],
    )
    return result.rows
  },

  // Today's marks of every cohort in training, or null when none has taken attendance yet.
  // total is everyone enrolled that day in the cohorts that took it; a missing mark is absent.
  async findToday(db: Database = pool, day?: string): Promise<TodayCounts | null> {
    const result = await db.query<TodayCounts & { takenCohorts: number }>(
      `WITH cohorts AS (
         SELECT c.CohortID, c.CohortNumber, ad.AttendanceDayID
         FROM Cohorts c
         LEFT JOIN AttendanceDays ad
           ON ad.CohortID = c.CohortID AND ad.AttendanceDate = ${dayParam(1)}
         WHERE c.Status = 'InTraining'
       ), marks AS (
         SELECT r.Status
         FROM cohorts c
         JOIN Enrollments e ON ${enrolledOn(dayParam(1))}
         LEFT JOIN AttendanceRecords r
           ON r.AttendanceDayID = c.AttendanceDayID AND r.TraineeID = e.TraineeID
         WHERE c.AttendanceDayID IS NOT NULL
       )
       SELECT ${dayParam(1)}::text AS "date",
         COUNT(*) FILTER (WHERE Status IN ('Present', 'Late'))::int AS "presentOrLate",
         COUNT(*) FILTER (WHERE Status IS NULL OR Status = 'Absent')::int AS "absent",
         COUNT(*) FILTER (WHERE Status = 'Excused')::int AS "excused",
         COUNT(*)::int AS "total",
         (SELECT COUNT(*)::int FROM cohorts WHERE AttendanceDayID IS NOT NULL) AS "takenCohorts",
         COALESCE((SELECT array_agg(CohortNumber ORDER BY CohortNumber) FROM cohorts
                   WHERE AttendanceDayID IS NULL), '{}') AS "notTakenCohorts"
       FROM marks`,
      [day ?? null],
    )
    const { takenCohorts, ...counts } = result.rows[0]
    return takenCohorts === 0 ? null : counts
  },

  // Every cohort in training or upcoming, then the last one that closed
  async findCohorts(db: Database = pool): Promise<CohortRow[]> {
    const result = await db.query<CohortRow>(
      `SELECT c.CohortID AS "cohortId", c.CohortNumber AS "cohortNumber", t.TrackName AS "trackName",
         c.Status AS "status", c.StartDate::text AS "startDate", c.EndDate::text AS "endDate",
         (SELECT COUNT(*)::int FROM Enrollments e
          WHERE e.CohortID = c.CohortID AND e.Status <> 'Dropped') AS "traineeCount"
       FROM Cohorts c JOIN Tracks t ON t.TrackID = c.TrackID
       WHERE c.Status <> 'Closed'
         OR c.CohortID = (SELECT CohortID FROM Cohorts WHERE Status = 'Closed'
                          ORDER BY EndDate DESC, CohortNumber DESC LIMIT 1)
       ORDER BY CASE c.Status WHEN 'InTraining' THEN 0 WHEN 'Upcoming' THEN 1 ELSE 2 END,
         c.StartDate, c.CohortNumber`,
    )
    return result.rows
  },

  // Trainees in training under the minimum rate from Settings, the lowest first
  async findLowAttendance(
    db: Database = pool,
  ): Promise<Counted<LowAttendanceTrainee> & { minRate: number }> {
    const result = await db.query<Counted<LowAttendanceTrainee> & { minRate: number }>(
      `WITH minimum AS (
         SELECT COALESCE((SELECT SettingValue::numeric FROM Settings
                          WHERE SettingKey = 'min_attendance_rate'), 80) AS rate
       ), rates AS (
         SELECT e.TraineeID, u.FullName, c.CohortID, c.CohortNumber, ${rateSql} AS rate
         FROM Cohorts c
         JOIN Enrollments e ON ${activeEnrollment}
         JOIN Users u ON u.UserID = e.TraineeID
         WHERE c.Status = 'InTraining'
       ), low AS (
         SELECT * FROM rates WHERE rate < (SELECT rate FROM minimum)
       )
       SELECT (SELECT rate FROM minimum) AS "minRate",
         (SELECT COUNT(*)::int FROM low) AS "total",
         COALESCE((SELECT jsonb_agg(jsonb_build_object(
             'traineeId', TraineeID, 'fullName', FullName, 'cohortId', CohortID,
             'cohortNumber', CohortNumber, 'rate', rate) ORDER BY rate, FullName, TraineeID)
           FROM (SELECT * FROM low ORDER BY rate, FullName, TraineeID LIMIT $1) shown), '[]') AS "items"`,
      [OVERVIEW_LIST_LIMIT],
    )
    return result.rows[0]
  },

  // Absence requests still waiting for an answer, the soonest first
  async findPendingAbsenceRequests(db: Database = pool): Promise<Counted<PendingAbsenceRequest>> {
    const result = await db.query<Counted<PendingAbsenceRequest>>(
      `WITH pending AS (
         SELECT a.AbsenceRequestID, a.TraineeID, u.FullName, a.StartDate, a.EndDate, a.CreatedAt
         FROM AbsenceRequests a JOIN Users u ON u.UserID = a.TraineeID
         WHERE a.Status = 'Pending'
       )
       SELECT (SELECT COUNT(*)::int FROM pending) AS "total",
         COALESCE((SELECT jsonb_agg(jsonb_build_object(
             'absenceRequestId', AbsenceRequestID, 'traineeId', TraineeID, 'fullName', FullName,
             'startDate', StartDate::text, 'endDate', EndDate::text)
             ORDER BY StartDate, CreatedAt, AbsenceRequestID)
           FROM (SELECT * FROM pending ORDER BY StartDate, CreatedAt, AbsenceRequestID LIMIT $1) shown),
           '[]') AS "items"`,
      [OVERVIEW_LIST_LIMIT],
    )
    return result.rows[0]
  },

  // Requests not sent to their company yet: open, and the ones still waiting for matching
  async findHiringRequests(
    db: Database = pool,
  ): Promise<{ open: number; waitingForMatching: Counted<WaitingHiringRequest> }> {
    const result = await db.query<{
      open: number
      total: number
      items: WaitingHiringRequest[]
    }>(
      `WITH waiting AS (
         SELECT h.HiringRequestID, c.CompanyName, h.RoleTitle, h.DevelopersNeeded, h.Status,
           h.Deadline, h.CreatedAt
         FROM HiringRequests h JOIN Companies c ON c.CompanyID = h.CompanyID
         WHERE h.Status IN ('Open', 'Matching')
       )
       SELECT (SELECT COUNT(*)::int FROM HiringRequests
               WHERE Status IN ('Open', 'Matching', 'Sent')) AS "open",
         (SELECT COUNT(*)::int FROM waiting) AS "total",
         COALESCE((SELECT jsonb_agg(jsonb_build_object(
             'hiringRequestId', HiringRequestID, 'companyName', CompanyName,
             'roleTitle', RoleTitle, 'developersNeeded', DevelopersNeeded, 'status', Status)
             ORDER BY Deadline NULLS LAST, CreatedAt, HiringRequestID)
           FROM (SELECT * FROM waiting
                 ORDER BY Deadline NULLS LAST, CreatedAt, HiringRequestID LIMIT $1) shown),
           '[]') AS "items"`,
      [OVERVIEW_LIST_LIMIT],
    )
    const { open, total, items } = result.rows[0]
    return { open, waitingForMatching: { total, items } }
  },

  // Placements that have started: this year's by outcome, and the latest ones.
  // A placement that starts after the day is not counted yet.
  async findPlacements(
    db: Database = pool,
    day?: string,
  ): Promise<{
    thisYear: { total: number; kept: number; inInternship: number; notKept: number; left: number }
    recent: RecentPlacement[]
  }> {
    const result = await db.query(
      `SELECT jsonb_build_object(
           'total', COUNT(*), 'kept', COUNT(*) FILTER (WHERE Outcome = 'Kept'),
           'inInternship', COUNT(*) FILTER (WHERE Outcome = 'InInternship'),
           'notKept', COUNT(*) FILTER (WHERE Outcome = 'NotKept'),
           'left', COUNT(*) FILTER (WHERE Outcome = 'Left')) AS "thisYear",
         COALESCE((SELECT jsonb_agg(row_to_json(latest) ORDER BY "startDate" DESC, "placementId" DESC)
           FROM (SELECT p.PlacementID AS "placementId", m.TraineeID AS "traineeId",
                   u.FullName AS "fullName", co.CompanyName AS "companyName",
                   p.StartDate::text AS "startDate", p.Outcome AS "outcome"
                 FROM Placements p
                 JOIN Matches m ON m.MatchID = p.MatchID
                 JOIN Users u ON u.UserID = m.TraineeID
                 JOIN HiringRequests h ON h.HiringRequestID = m.HiringRequestID
                 JOIN Companies co ON co.CompanyID = h.CompanyID
                 WHERE p.StartDate <= ${dayParam(2)}
                 ORDER BY p.StartDate DESC, p.PlacementID DESC LIMIT $1) latest), '[]') AS "recent"
       FROM Placements
       WHERE StartDate >= date_trunc('year', ${dayParam(2)})::date AND StartDate <= ${dayParam(2)}`,
      [OVERVIEW_LIST_LIMIT, day ?? null],
    )
    return result.rows[0]
  },
}

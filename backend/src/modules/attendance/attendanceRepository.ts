// Attendance module: read assigned cohorts, rosters and daily records.
import type { PoolClient } from 'pg'
import { minRateSql, rateOf } from '../../db/attendanceRate'
import { pool } from '../../db/database'
import type { AttendanceInput, AbsenceInput, AbsenceFilters, Decision } from './attendanceSchema'

// The tests pass a client inside a transaction they roll back
type Database = typeof pool | PoolClient

const today = "(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Beirut')::date"

export async function assignedCohorts(userId: number) {
  const result = await pool.query(
    `SELECT c.CohortID AS "cohortId", c.CohortNumber AS "cohortNumber",
       ${today}::text AS "today" FROM Cohorts c
       WHERE EXISTS (SELECT 1 FROM CohortStaff s WHERE s.CohortID = c.CohortID AND s.UserID = $1)
       ORDER BY (c.Status = 'InTraining') DESC, c.StartDate DESC`,
    [userId],
  )
  return result.rows
}

export async function assignment(client: PoolClient, userId: number, cohortId: number) {
  const result = await client.query<{ today: string }>(
    `SELECT ${today}::text AS "today"
       FROM CohortStaff WHERE UserID = $1 AND CohortID = $2 FOR SHARE`,
    [userId, cohortId],
  )
  return result.rows[0]
}

// True when the trainee has an Approved absence request covering that date (SCRUM-98)
function approvedLeave(trainee: string, date: string): string {
  return `EXISTS (SELECT 1 FROM AbsenceRequests a WHERE a.TraineeID = ${trainee}
    AND a.Status = 'Approved' AND ${date} BETWEEN a.StartDate AND a.EndDate)`
}

// Who has an Approved request that day; Pending ones are locked too, so an approval waits for the save
export async function lockLeaves(client: PoolClient, traineeIds: number[], date: string) {
  const result = await client.query<{ traineeId: number; status: string }>(
    `SELECT TraineeID AS "traineeId", Status AS "status" FROM AbsenceRequests
       WHERE TraineeID = ANY($1::int[]) AND Status IN ('Pending', 'Approved')
         AND $2::date BETWEEN StartDate AND EndDate
       FOR SHARE`,
    [traineeIds, date],
  )
  return new Set(result.rows.filter((row) => row.status === 'Approved').map((row) => row.traineeId))
}

export async function roster(client: PoolClient, cohortId: number, date: string) {
  const result = await client.query<{
    traineeId: number
    fullName: string
    status: 'Excused' | null
    arrivalTime: null
    approvedLeave: boolean
  }>(
    `SELECT e.TraineeID AS "traineeId", u.FullName AS "fullName",
         CASE WHEN ${approvedLeave('e.TraineeID', '$2::date')} THEN 'Excused' END AS "status",
         NULL AS "arrivalTime", ${approvedLeave('e.TraineeID', '$2::date')} AS "approvedLeave"
       FROM Enrollments e JOIN Users u ON u.UserID = e.TraineeID
       WHERE e.CohortID = $1 AND e.JoinedAt <= $2::date
         AND (e.Status IN ('Enrolled', 'InTraining') OR e.LeftAt >= $2::date)
       ORDER BY u.FullName, e.TraineeID FOR SHARE OF e`,
    [cohortId, date],
  )
  return result.rows
}

type Day = { dayId: number; cohortId: number; date: string; mode: AttendanceInput['mode'] }
const columns =
  'AttendanceDayID AS "dayId", CohortID AS "cohortId", AttendanceDate::text AS "date", Mode AS "mode"'

export async function findDay(client: PoolClient, cohortId: number, date: string) {
  return (
    await client.query<Day>(
      `SELECT ${columns} FROM AttendanceDays
       WHERE CohortID = $1 AND AttendanceDate = $2 FOR SHARE`,
      [cohortId, date],
    )
  ).rows[0]
}

export async function lockDay(client: PoolClient, dayId: number) {
  return (
    await client.query<Day>(
      `SELECT ${columns} FROM AttendanceDays
       WHERE AttendanceDayID = $1 FOR UPDATE`,
      [dayId],
    )
  ).rows[0]
}

export async function readRecords(client: PoolClient, dayId: number) {
  return (
    await client.query(
      `SELECT r.TraineeID AS "traineeId", u.FullName AS "fullName",
       r.Status AS "status", to_char(r.ArrivalTime, 'HH24:MI') AS "arrivalTime",
       ${approvedLeave('r.TraineeID', 'd.AttendanceDate')} AS "approvedLeave"
       FROM AttendanceRecords r JOIN Users u ON u.UserID = r.TraineeID
       JOIN AttendanceDays d ON d.AttendanceDayID = r.AttendanceDayID
       WHERE r.AttendanceDayID = $1 ORDER BY u.FullName, r.TraineeID`,
      [dayId],
    )
  ).rows
}

export async function createDay(
  client: PoolClient,
  cohortId: number,
  userId: number,
  input: AttendanceInput,
) {
  return (
    await client.query<Day>(
      `INSERT INTO AttendanceDays (CohortID, AttendanceDate, Mode, TakenBy)
       VALUES ($1, $2, $3, $4) RETURNING ${columns}`,
      [cohortId, input.date, input.mode, userId],
    )
  ).rows[0]
}

export async function replaceDay(client: PoolClient, dayId: number, mode: Day['mode']) {
  await client.query('UPDATE AttendanceDays SET Mode = $2 WHERE AttendanceDayID = $1', [
    dayId,
    mode,
  ])
  await client.query('DELETE FROM AttendanceRecords WHERE AttendanceDayID = $1', [dayId])
}

export async function insertRecords(
  client: PoolClient,
  dayId: number,
  records: AttendanceInput['records'],
  updatedBy: number | null,
) {
  await client.query(
    `INSERT INTO AttendanceRecords (AttendanceDayID, TraineeID, Status, ArrivalTime, UpdatedBy)
       SELECT $1, t.id, t.mark, t.arrival, $2 FROM unnest($3::int[], $4::attendance_status[], $5::time[])
       AS t(id, mark, arrival)`,
    [
      dayId,
      updatedBy,
      records.map((r) => r.traineeId),
      records.map((r) => r.status),
      records.map((r) => r.arrivalTime ?? null),
    ],
  )
}

// Read days, marks and rates in a single snapshot, even during a correction.
// A missing mark stays blank. Count recorded days within each enrollment, including both endpoints.
export async function readRegister(cohortId: number, monthStart: string, db: Database = pool) {
  const result = await db.query(
    `WITH days AS (
       SELECT AttendanceDayID, AttendanceDate, Mode
       FROM AttendanceDays
       WHERE CohortID = $1 AND AttendanceDate >= $2::date
         AND AttendanceDate < $2::date + INTERVAL '1 month'
     ), roster AS (
       SELECT e.TraineeID, u.FullName, e.JoinedAt, e.LeftAt
       FROM Enrollments e JOIN Users u ON u.UserID = e.TraineeID
       WHERE EXISTS (SELECT 1 FROM days)
         AND e.CohortID = $1 AND e.JoinedAt < $2::date + INTERVAL '1 month'
         AND (e.LeftAt IS NULL OR e.LeftAt >= $2::date)
     ), totals AS (
       SELECT r.TraineeID, r.FullName,
         COALESCE(jsonb_object_agg(d.AttendanceDate::text, a.Status)
           FILTER (WHERE a.Status IS NOT NULL), '{}') AS marks,
         -- The arrival time of each Late day, ex: {"2026-12-10": "10:30"}
         COALESCE(jsonb_object_agg(d.AttendanceDate::text, to_char(a.ArrivalTime, 'HH24:MI'))
           FILTER (WHERE a.Status = 'Late' AND a.ArrivalTime IS NOT NULL), '{}') AS arrivals,
         ${rateOf('d.AttendanceDayID', 'a.Status')} AS rate
       FROM roster r
       LEFT JOIN days d ON d.AttendanceDate >= r.JoinedAt
         AND (r.LeftAt IS NULL OR d.AttendanceDate <= r.LeftAt)
       LEFT JOIN AttendanceRecords a ON a.AttendanceDayID = d.AttendanceDayID
         AND a.TraineeID = r.TraineeID
       GROUP BY r.TraineeID, r.FullName
     )
     SELECT COALESCE((SELECT jsonb_agg(jsonb_build_object(
              'date', AttendanceDate, 'mode', Mode) ORDER BY AttendanceDate) FROM days), '[]') AS days,
       ${minRateSql} AS "minRate",
       COALESCE((SELECT jsonb_agg(jsonb_build_object(
         'traineeId', TraineeID, 'fullName', FullName, 'marks', marks, 'arrivals', arrivals,
         'rate', rate)
         ORDER BY FullName, TraineeID) FROM totals), '[]') AS trainees
     FROM Cohorts WHERE CohortID = $1`,
    [cohortId, monthStart],
  )
  return result.rows[0]
}
// Earliest allowed absence date using Beirut time.
export async function earliestAbsence(client: PoolClient) {
  const result = await client.query<{ earliest: string }>(
    `SELECT (${today} - 7)::text AS "earliest"`,
  )
  return result.rows[0].earliest
}
// Check that the absence falls within the trainee's enrollment.
export async function absenceWithinEnrollment(
  client: PoolClient,
  traineeId: number,
  input: AbsenceInput,
) {
  const result = await client.query<{ valid: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM Enrollments e
       JOIN Cohorts c ON c.CohortID = e.CohortID
       WHERE e.TraineeID = $1
         AND e.JoinedAt <= $2::date
         AND c.EndDate >= $3::date
         AND (e.LeftAt IS NULL OR e.LeftAt >= $3::date)
     ) AS valid`,
    [traineeId, input.startDate, input.endDate],
  )

  return result.rows[0].valid
}
// Save a new absence request and return its ID.
export async function insertAbsence(client: PoolClient, userId: number, input: AbsenceInput) {
  const result = await client.query<{ id: number }>(
    `INSERT INTO AbsenceRequests (TraineeID, StartDate, EndDate, Reason)
     VALUES ($1, $2, $3, $4)
     RETURNING AbsenceRequestID AS id`,
    [userId, input.startDate, input.endDate, input.reason],
  )

  return result.rows[0].id
}
// Read absence requests according to permissions and filters.
export async function absences(
  client: PoolClient,
  scope: { trainerId?: number; traineeId?: number },
  filters: AbsenceFilters = {},
  id?: number,
  lock = false,
) {
  const result = await client.query(
    `SELECT
       a.AbsenceRequestID AS "id",
       a.TraineeID AS "traineeId",
       u.FullName AS "fullName",
       c.CohortID AS "cohortId",
       c.CohortNumber AS "cohortNumber",
       a.StartDate::text AS "startDate",
       a.EndDate::text AS "endDate",
       a.Reason AS "reason",
       a.Status AS "status",
       a.ReviewedBy AS "reviewedBy",
       reviewer.FullName AS "reviewedByName",
       a.ReviewedAt AS "reviewedAt",
       a.CreatedAt AS "createdAt"
     FROM AbsenceRequests a
     JOIN Users u ON u.UserID = a.TraineeID
     LEFT JOIN Users reviewer ON reviewer.UserID = a.ReviewedBy
       LEFT JOIN LATERAL (
       SELECT co.CohortID, co.CohortNumber
       FROM Enrollments e
       JOIN Cohorts co ON co.CohortID = e.CohortID
       WHERE e.TraineeID = a.TraineeID
         AND e.JoinedAt <= a.StartDate
         AND (e.LeftAt IS NULL OR e.LeftAt >= a.StartDate)
       ORDER BY e.JoinedAt DESC, e.EnrollmentID DESC
       LIMIT 1
     ) c ON TRUE
           WHERE ($1::int IS NULL OR a.TraineeID = $1)
       AND ($2::int IS NULL OR EXISTS (
         SELECT 1 FROM CohortStaff s
         WHERE s.CohortID = c.CohortID
           AND s.UserID = $2
       ))
       AND ($3::int IS NULL OR c.CohortID = $3)
       AND ($4::request_status IS NULL OR a.Status = $4)
       AND ($5::int IS NULL OR a.AbsenceRequestID = $5)
     ORDER BY a.CreatedAt DESC, a.AbsenceRequestID DESC
     ${lock ? 'FOR UPDATE OF a' : ''}`,
    [scope.traineeId, scope.trainerId, filters.cohortId, filters.status, id],
  )

  return result.rows
}
// Review a pending request and correct saved absences when approved.
export async function decideAbsence(
  client: PoolClient,
  id: number,
  status: Decision,
  userId: number,
  cohortId: number | null,
): Promise<number[] | null> {
  const result = await client.query(
    `UPDATE AbsenceRequests
     SET Status = $2,
         ReviewedBy = $3,
         ReviewedAt = NOW()
     WHERE AbsenceRequestID = $1
       AND Status = 'Pending'`,
    [id, status, userId],
  )

  if (result.rowCount === 0) return null

  // The attendance days whose Absent mark became Excused, so the service can log each one
  let excusedDays: number[] = []
  if (status === 'Approved') {
    const excused = await client.query<{ dayId: number }>(
      `UPDATE AttendanceRecords r
       SET Status = 'Excused',
           UpdatedBy = $2,
           UpdatedAt = NOW()
       FROM AttendanceDays d, AbsenceRequests a, Enrollments e
       WHERE a.AbsenceRequestID = $1
         AND r.TraineeID = a.TraineeID
         AND r.Status = 'Absent'
         AND d.AttendanceDayID = r.AttendanceDayID
         AND d.AttendanceDate BETWEEN a.StartDate AND a.EndDate
         AND e.TraineeID = a.TraineeID
         AND e.CohortID = d.CohortID
         AND d.CohortID = $3
         AND d.AttendanceDate >= e.JoinedAt
         AND (e.LeftAt IS NULL OR d.AttendanceDate <= e.LeftAt)
       RETURNING r.AttendanceDayID AS "dayId"`,
      [id, userId, cohortId],
    )
    excusedDays = excused.rows.map((row) => row.dayId).sort((x, y) => x - y)
  }

  return excusedDays
}
// Read the signed-in trainee's monthly attendance and attendance rate.
export async function readMyAttendance(traineeId: number, monthStart: string, db: Database = pool) {
  const result = await db.query(
    `WITH days AS (
       SELECT
         d.AttendanceDate,
         d.Mode,
         r.Status,
         r.ArrivalTime
       FROM AttendanceDays d
       LEFT JOIN AttendanceRecords r
         ON r.AttendanceDayID = d.AttendanceDayID
         AND r.TraineeID = $1
       WHERE d.AttendanceDate >= $2::date
         AND d.AttendanceDate < $2::date + INTERVAL '1 month'
         AND EXISTS (
           SELECT 1 FROM Enrollments e
           WHERE e.TraineeID = $1
             AND e.CohortID = d.CohortID
             AND e.JoinedAt <= d.AttendanceDate
             AND (e.LeftAt IS NULL OR e.LeftAt >= d.AttendanceDate)
         )
     )
     SELECT
       COALESCE(
         jsonb_agg(
           jsonb_build_object(
             'date', AttendanceDate,
             'mode', Mode,
             'status', Status,
             'arrivalTime', to_char(ArrivalTime, 'HH24:MI')
           )
           ORDER BY AttendanceDate
         ),
         '[]'::jsonb
       ) AS days,
       ${rateOf('AttendanceDate', 'Status')} AS rate,
       ${minRateSql} AS "minRate"
     FROM days`,
    [traineeId, monthStart],
  )
  return result.rows[0]
}

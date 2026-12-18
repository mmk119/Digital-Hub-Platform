// Attendance module: read assigned cohorts, rosters and daily records.
import type { PoolClient } from 'pg'
import { pool } from '../../db/database'
import type { AttendanceInput } from './attendanceSchema'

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

export async function roster(client: PoolClient, cohortId: number, date: string) {
  const result = await client.query<{
    traineeId: number
    fullName: string
    status: 'Excused' | null
    arrivalTime: null
  }>(
    `SELECT e.TraineeID AS "traineeId", u.FullName AS "fullName",
         CASE WHEN EXISTS (
           SELECT 1 FROM AbsenceRequests a WHERE a.TraineeID = e.TraineeID
           AND a.Status = 'Approved' AND $2::date BETWEEN a.StartDate AND a.EndDate)
         THEN 'Excused' END AS "status", NULL AS "arrivalTime"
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
       r.Status AS "status", to_char(r.ArrivalTime, 'HH24:MI') AS "arrivalTime"
       FROM AttendanceRecords r JOIN Users u ON u.UserID = r.TraineeID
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

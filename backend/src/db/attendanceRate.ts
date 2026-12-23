import type { PoolClient } from 'pg'
import { pool } from './database'

// SCRUM-104: the one attendance rate rule, used everywhere a rate is worked out, so the register,
// the trainee profile and list, the cohort list, AI matching, the overview and My attendance
// can never disagree. Decided with Rim on Dec 21: an approved leave never lowers a rate.
//
//   rate    = (Present + Late) ÷ (days recorded while enrolled − Excused days) × 100
//   absence = 100 − rate, the Absent days (and days with no mark) out of the same days
//
// A recorded day with no mark for the trainee counts as absent. A trainee whose only days are
// excused, or who has no recorded day yet, has no rate (null). Rates keep one decimal.

// The rate over rows that are one recorded day each: day is a column that is null on the empty
// row a LEFT JOIN gives when there is no day, status is the trainee's mark (null when none)
export function rateOf(day: string, status: string): string {
  return `${roundedRate(day, status)}::float8`
}

// The absence rate over the same rows: every counted day is attended or not, so the two add up
// to 100 exactly, even after rounding. The subtraction is done on the exact decimal, before
// turning it into a float, or 100 - 85.7 would give 14.299999999999997
export function absenceOf(day: string, status: string): string {
  return `(100 - ${roundedRate(day, status)})::float8`
}

// The rate as an exact decimal with one decimal place (numeric in PostgreSQL)
function roundedRate(day: string, status: string): string {
  return `ROUND(100.0 * COUNT(${day}) FILTER (WHERE ${status} IN ('Present', 'Late'))
    / NULLIF(COUNT(${day}) FILTER (WHERE ${status} IS DISTINCT FROM 'Excused'), 0), 1)`
}

// The days of enrollment e (an Enrollments row, or a row with the same columns): the cohort's
// recorded days from the day the trainee joined to the day they left, both included
function enrollmentDays(e: string): string {
  return `FROM AttendanceDays d
    LEFT JOIN AttendanceRecords r
      ON r.AttendanceDayID = d.AttendanceDayID AND r.TraineeID = ${e}.TraineeID
    WHERE d.CohortID = ${e}.CohortID AND d.AttendanceDate >= ${e}.JoinedAt
      AND (${e}.LeftAt IS NULL OR d.AttendanceDate <= ${e}.LeftAt)`
}

// The rate of one enrollment, as a subquery
export function enrollmentRate(e = 'e'): string {
  return `(SELECT ${rateOf('d.AttendanceDayID', 'r.Status')} ${enrollmentDays(e)})`
}

// The absence rate of one enrollment, as a subquery
export function enrollmentAbsence(e = 'e'): string {
  return `(SELECT ${absenceOf('d.AttendanceDayID', 'r.Status')} ${enrollmentDays(e)})`
}

// The rate of a whole cohort (c): every trainee's counted days added together, with the same rule,
// so a cohort's average is what its trainees' days really were
export function cohortRate(c = 'c'): string {
  return `(SELECT ${rateOf('d.AttendanceDayID', 'r.Status')}
    FROM Enrollments ce
    JOIN AttendanceDays d ON d.CohortID = ce.CohortID AND d.AttendanceDate >= ce.JoinedAt
      AND (ce.LeftAt IS NULL OR d.AttendanceDate <= ce.LeftAt)
    LEFT JOIN AttendanceRecords r
      ON r.AttendanceDayID = d.AttendanceDayID AND r.TraineeID = ce.TraineeID
    WHERE ce.CohortID = ${c}.CohortID)`
}

// The center's minimum rate, from Settings, 80 when it is missing
export const minRateSql = `COALESCE((SELECT SettingValue::float8 FROM Settings
  WHERE SettingKey = 'min_attendance_rate'), 80)`

// The minimum as a number, for the answers that show it next to the rates
export async function readMinRate(db: Pick<PoolClient, 'query'> = pool): Promise<number> {
  const result = await db.query<{ minRate: number }>(`SELECT ${minRateSql} AS "minRate"`)
  return result.rows[0].minRate
}

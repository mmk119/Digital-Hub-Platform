import { pool } from '../../db/database'
import type { StipendMark } from './stipendRules'

interface StipendRows {
  month: string
  days: StipendMark[]
  // A trainer sees only their cohorts; true when the month also has days in another cohort
  partial: boolean
}

// Access matches the trainee profile. One snapshot for permission, month and attendance.
// Count each calendar day once if enrollment periods overlap; prefer a real mark, then
// the latest enrollment. An unmarked day during enrollment is Absent, not a holiday.
export async function readStipend(
  traineeId: number,
  trainerId: number | null,
  month: string | undefined,
): Promise<StipendRows | null> {
  const result = await pool.query<StipendRows>(
    `WITH target AS (
       SELECT u.UserID, COALESCE($3::text,
         to_char(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Beirut', 'YYYY-MM')) AS month
       FROM Users u
       WHERE u.UserID = $1 AND u.Role = 'Trainee'
         AND ($2::int IS NULL OR EXISTS (
           SELECT 1 FROM Enrollments e JOIN CohortStaff s ON s.CohortID = e.CohortID
           WHERE e.TraineeID = u.UserID AND s.UserID = $2
         ))
     )
     SELECT t.month, COALESCE((
       SELECT jsonb_agg(jsonb_build_object(
         'date', d.date, 'status', d.status, 'arrivalTime', d.arrival_time
       ) ORDER BY d.date)
       FROM (
         SELECT DISTINCT ON (a.AttendanceDate)
           a.AttendanceDate::text AS date,
           COALESCE(r.Status, 'Absent') AS status,
           to_char(r.ArrivalTime, 'HH24:MI') AS arrival_time
         FROM Enrollments e
         JOIN AttendanceDays a ON a.CohortID = e.CohortID
           AND a.AttendanceDate >= e.JoinedAt
           AND (e.LeftAt IS NULL OR a.AttendanceDate <= e.LeftAt)
         LEFT JOIN AttendanceRecords r ON r.AttendanceDayID = a.AttendanceDayID
           AND r.TraineeID = t.UserID
         WHERE e.TraineeID = t.UserID
           AND ($2::int IS NULL OR EXISTS (
             SELECT 1 FROM CohortStaff s
             WHERE s.CohortID = e.CohortID AND s.UserID = $2
           ))
           AND a.AttendanceDate >= (t.month || '-01')::date
           AND a.AttendanceDate < (t.month || '-01')::date + INTERVAL '1 month'
           AND a.AttendanceDate <= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Beirut')::date
         ORDER BY a.AttendanceDate, (r.Status IS NOT NULL) DESC,
           e.JoinedAt DESC, e.EnrollmentID DESC
       ) d
     ), '[]'::jsonb) AS days,
     ($2::int IS NOT NULL AND EXISTS (
       SELECT 1 FROM Enrollments e
       JOIN AttendanceDays a ON a.CohortID = e.CohortID
         AND a.AttendanceDate >= e.JoinedAt
         AND (e.LeftAt IS NULL OR a.AttendanceDate <= e.LeftAt)
       WHERE e.TraineeID = t.UserID
         AND NOT EXISTS (
           SELECT 1 FROM CohortStaff s WHERE s.CohortID = e.CohortID AND s.UserID = $2
         )
         AND a.AttendanceDate >= (t.month || '-01')::date
         AND a.AttendanceDate < (t.month || '-01')::date + INTERVAL '1 month'
         AND a.AttendanceDate <= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Beirut')::date
     )) AS partial
     FROM target t`,
    [traineeId, trainerId, month ?? null],
  )
  return result.rows[0] ?? null
}

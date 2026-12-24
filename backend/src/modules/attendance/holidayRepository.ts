// SCRUM-99: the list of public holidays. A holiday has no attendance day, so it never counts in a rate.
import type { PoolClient } from 'pg'
import { pool } from '../../db/database'

export type Holiday = { date: string; name: string }

const columns = `HolidayDate::text AS "date", Name AS "name"`

export async function listHolidays(from: string | null, to: string | null) {
  const result = await pool.query<Holiday>(
    `SELECT ${columns} FROM Holidays
       WHERE ($1::date IS NULL OR HolidayDate >= $1::date)
         AND ($2::date IS NULL OR HolidayDate <= $2::date)
       ORDER BY HolidayDate`,
    [from, to],
  )
  return result.rows
}

// A holiday change and an attendance save on the same date wait for each other
export async function lockDate(client: PoolClient, date: string) {
  await client.query(`SELECT pg_advisory_xact_lock(hashtextextended('holiday ' || $1::date, 0))`, [
    date,
  ])
}

export async function findHoliday(client: PoolClient, date: string) {
  const result = await client.query<Holiday>(
    `SELECT ${columns} FROM Holidays WHERE HolidayDate = $1::date`,
    [date],
  )
  return result.rows[0] ?? null
}

// True when any cohort already has an attendance day on that date
export async function attendanceTaken(client: PoolClient, date: string) {
  const result = await client.query<{ taken: boolean }>(
    'SELECT EXISTS (SELECT 1 FROM AttendanceDays WHERE AttendanceDate = $1::date) AS "taken"',
    [date],
  )
  return result.rows[0].taken
}

export async function insertHoliday(client: PoolClient, holiday: Holiday, userId: number) {
  const result = await client.query<Holiday>(
    `INSERT INTO Holidays (HolidayDate, Name, CreatedBy) VALUES ($1::date, $2, $3)
       ON CONFLICT (HolidayDate) DO NOTHING RETURNING ${columns}`,
    [holiday.date, holiday.name, userId],
  )
  return result.rows[0] ?? null
}

export async function deleteHoliday(client: PoolClient, date: string) {
  const result = await client.query<Holiday>(
    `DELETE FROM Holidays WHERE HolidayDate = $1::date RETURNING ${columns}`,
    [date],
  )
  return result.rows[0] ?? null
}

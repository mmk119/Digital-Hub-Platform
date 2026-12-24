// SCRUM-99: directors and admins keep the holiday list; attendance is never taken on a holiday.
import type { PoolClient } from 'pg'
import { writeAudit } from '../../db/audit'
import { withTransaction } from '../../db/transaction'
import { HttpError } from '../../errors/HttpError'
import * as repo from './holidayRepository'
import type { HolidayInput, HolidayRange } from './attendanceSchema'

export function getHolidays({ from, to }: HolidayRange) {
  return repo.listHolidays(from ?? null, to ?? null)
}

// Called before attendance is saved: locks the date, then refuses a holiday
export async function refuseHoliday(client: PoolClient, date: string) {
  await repo.lockDate(client, date)
  const holiday = await repo.findHoliday(client, date)
  if (holiday) throw new HttpError(400, `${holiday.name} is a holiday, so attendance isn't taken.`)
}

// A 409 with the message under the date field, so the form can show it there
function dateConflict(message: string): never {
  throw new HttpError(409, message, [{ field: 'date', message }])
}

export function addHoliday(userId: number, input: HolidayInput) {
  return withTransaction(async (client) => {
    await repo.lockDate(client, input.date)
    if (await repo.findHoliday(client, input.date)) dateConflict('This day is already a holiday.')
    if (await repo.attendanceTaken(client, input.date)) {
      dateConflict("Attendance was already taken on this day, so it can't be a holiday.")
    }
    const holiday = await repo.insertHoliday(client, input, userId)
    if (!holiday) dateConflict('This day is already a holiday.')
    await writeAudit(
      { userId, action: 'holiday.add', entity: 'Holidays', entityId: null, details: holiday },
      client,
    )
    return holiday
  })
}

export function removeHoliday(userId: number, date: string) {
  return withTransaction(async (client) => {
    await repo.lockDate(client, date)
    const holiday = await repo.deleteHoliday(client, date)
    if (!holiday) throw new HttpError(404, "This day isn't a holiday.")
    await writeAudit(
      { userId, action: 'holiday.remove', entity: 'Holidays', entityId: null, details: holiday },
      client,
    )
    return holiday
  })
}

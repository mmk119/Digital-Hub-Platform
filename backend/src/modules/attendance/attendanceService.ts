// Attendance module: save the day and the complete roster in one transaction.
import type { PoolClient } from 'pg'
import { withTransaction } from '../../db/transaction'
import { HttpError } from '../../errors/HttpError'
import * as repo from './attendanceRepository'
import type { AttendanceInput } from './attendanceSchema'

async function checkAccess(client: PoolClient, userId: number, cohortId: number, date: string) {
  const staff = await repo.assignment(client, userId, cohortId)
  // Another trainer's cohort answers 404, the same as requireCohortStaff
  if (!staff) throw new HttpError(404, 'Cohort not found.')
  if (date > staff.today) throw new HttpError(400, 'Attendance cannot be taken for a future date.')
  return staff.today
}

export function getDay(userId: number, cohortId: number, date: string) {
  return withTransaction(async (client) => {
    await checkAccess(client, userId, cohortId, date)
    const day = await repo.findDay(client, cohortId, date)
    if (day) return { ...day, records: await repo.readRecords(client, day.dayId) }
    return {
      dayId: null,
      cohortId,
      date,
      mode: 'Onsite',
      records: await repo.roster(client, cohortId, date),
    }
  })
}

type Target = { cohortId: number } | { dayId: number }

export function saveDay(userId: number, target: Target, input: AttendanceInput) {
  return withTransaction(async (client) => {
    let dayId: number
    let cohortId: number
    if ('dayId' in target) {
      const day = await repo.lockDay(client, target.dayId)
      if (!day) throw new HttpError(404, 'Attendance day not found.')
      cohortId = day.cohortId
      const today = await checkAccess(client, userId, cohortId, input.date)
      if (day.date !== today || input.date !== day.date)
        throw new HttpError(400, "Only today's attendance can be corrected.")
      dayId = day.dayId
    } else {
      cohortId = target.cohortId
      await checkAccess(client, userId, cohortId, input.date)
      dayId = (await repo.createDay(client, cohortId, userId, input)).dayId
    }
    const trainees = await repo.roster(client, cohortId, input.date)
    const ids = new Set(input.records.map((r) => r.traineeId))
    if (
      ids.size !== input.records.length ||
      ids.size !== trainees.length ||
      trainees.some((t) => !ids.has(t.traineeId))
    ) {
      throw new HttpError(400, 'Include every enrolled trainee exactly once.')
    }
    const editing = 'dayId' in target
    if (editing) await repo.replaceDay(client, dayId, input.mode)
    await repo.insertRecords(client, dayId, input.records, editing ? userId : null)
    return {
      dayId,
      cohortId,
      date: input.date,
      mode: input.mode,
      records: await repo.readRecords(client, dayId),
    }
  })
}

export async function getRegister(cohortId: number, month: string) {
  const register = await repo.readRegister(cohortId, month + '-01')
  if (!register) throw new HttpError(404, 'Cohort not found.')
  return register
}

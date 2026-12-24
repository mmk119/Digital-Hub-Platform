// Attendance module: save the day and the complete roster in one transaction.
import type { PoolClient } from 'pg'
import { writeAudit } from '../../db/audit'
import { withTransaction } from '../../db/transaction'
import { HttpError } from '../../errors/HttpError'
import * as repo from './attendanceRepository'
import { findHoliday } from './holidayRepository'
import { refuseHoliday } from './holidayService'
import type { AuthUser } from '../../middleware/auth'
import type { AttendanceInput, AbsenceInput, AbsenceFilters, Decision } from './attendanceSchema'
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
    // SCRUM-99: on a holiday the page shows a banner instead of the sheet
    const holiday = await findHoliday(client, date)
    const day = await repo.findDay(client, cohortId, date)
    if (day) return { ...day, holiday, records: await repo.readRecords(client, day.dayId) }
    return {
      dayId: null,
      cohortId,
      date,
      mode: 'Onsite',
      holiday,
      records: await repo.roster(client, cohortId, date),
    }
  })
}

type Target = { cohortId: number } | { dayId: number }
type SavedMarks = Map<number, { status: string; arrivalTime: string | null }>

// SCRUM-98: Excused only with an approved leave, which keeps the trainee Excused (or their unchanged Present or Late saved before it)
function checkExcused(input: AttendanceInput, approved: Set<number>, saved: SavedMarks | null) {
  const details: { field: string; message: string }[] = []
  input.records.forEach((record, index) => {
    const field = `records.${index}.status`
    if (record.status === 'Excused' && !approved.has(record.traineeId)) {
      details.push({ field, message: 'Excused comes only from an approved absence request.' })
    }
    if (record.status !== 'Excused' && approved.has(record.traineeId)) {
      const before = saved?.get(record.traineeId)
      const keepsSavedMark =
        (before?.status === 'Present' || before?.status === 'Late') &&
        before.status === record.status &&
        before.arrivalTime === (record.arrivalTime ?? null)
      if (!keepsSavedMark) {
        details.push({ field, message: 'This trainee has an approved absence for this day.' })
      }
    }
  })
  if (details.length) {
    const message =
      details.length === 1 ? details[0].message : 'Some marks need fixing. Check the marked rows.'
    throw new HttpError(400, message, details)
  }
}

// A correction is logged once per trainee whose mark changed, and once if the mode changed
async function logCorrection(
  client: PoolClient,
  userId: number,
  day: { dayId: number; mode: AttendanceInput['mode'] },
  input: AttendanceInput,
) {
  const before = new Map<number, { status: string; arrivalTime: string | null }>(
    (await repo.readRecords(client, day.dayId)).map((r) => [r.traineeId, r]),
  )
  const log = (details: Record<string, unknown>) =>
    writeAudit(
      {
        userId,
        action: 'attendance.correct',
        entity: 'AttendanceDays',
        entityId: day.dayId,
        details,
      },
      client,
    )
  if (day.mode !== input.mode) await log({ from: day.mode, to: input.mode })
  // ex: "Late at 09:10", so a changed arrival time shows too
  const mark = (status: string, arrivalTime: string | null) =>
    arrivalTime ? `${status} at ${arrivalTime}` : status
  for (const record of input.records) {
    const old = before.get(record.traineeId)
    const from = old ? mark(old.status, old.arrivalTime) : null
    const to = mark(record.status, record.arrivalTime ?? null)
    if (from !== to) await log({ traineeId: record.traineeId, from, to })
  }
}

export function saveDay(userId: number, target: Target, input: AttendanceInput) {
  return withTransaction(async (client) => {
    let dayId: number
    let cohortId: number
    let previous: { dayId: number; mode: AttendanceInput['mode'] } | null = null
    let saved: SavedMarks | null = null
    if ('dayId' in target) {
      const day = await repo.lockDay(client, target.dayId)
      if (!day) throw new HttpError(404, 'Attendance day not found.')
      cohortId = day.cohortId
      const today = await checkAccess(client, userId, cohortId, input.date)
      if (day.date !== today || input.date !== day.date)
        throw new HttpError(400, "Only today's attendance can be corrected.")
      await refuseHoliday(client, input.date)
      dayId = day.dayId
      previous = day
      saved = new Map((await repo.readRecords(client, dayId)).map((r) => [r.traineeId, r]))
    } else {
      cohortId = target.cohortId
      await checkAccess(client, userId, cohortId, input.date)
      await refuseHoliday(client, input.date)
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
    checkExcused(input, await repo.lockLeaves(client, [...ids], input.date), previous && saved)
    if (previous) {
      await logCorrection(client, userId, previous, input)
      await repo.replaceDay(client, dayId, input.mode)
    }
    await repo.insertRecords(client, dayId, input.records, previous ? userId : null)
    return {
      dayId,
      cohortId,
      date: input.date,
      mode: input.mode,
      // A saved day is never a holiday, so the shape stays the same as getDay's
      holiday: null,
      records: await repo.readRecords(client, dayId),
    }
  })
}

export async function getRegister(cohortId: number, month: string) {
  const register = await repo.readRegister(cohortId, month + '-01')
  if (!register) throw new HttpError(404, 'Cohort not found.')
  return register
}
export function requestAbsence(userId: number, input: AbsenceInput) {
  return withTransaction(async (client) => {
    const earliest = await repo.earliestAbsence(client)

    if (input.startDate < earliest) {
      const message = 'You can request an absence for the last 7 days at most.'
      throw new HttpError(400, message, [{ field: 'startDate', message }])
    }

    const valid = await repo.absenceWithinEnrollment(client, userId, input)

    if (!valid) {
      const message = 'Choose dates within your enrollment period.'
      throw new HttpError(400, message, [{ field: 'startDate', message }])
    }

    const id = await repo.insertAbsence(client, userId, input)

    const [request] = await repo.absences(client, { traineeId: userId }, {}, id)

    return request
  })
}
function absenceScope(user: AuthUser) {
  if (user.role === 'Trainer') {
    return { trainerId: user.id }
  }

  if (user.role === 'Director' || user.role === 'Admin') {
    return {}
  }

  throw new HttpError(403, 'Staff access required.')
}
export function listAbsences(user: AuthUser, filters: AbsenceFilters = {}) {
  const scope = user.role === 'Trainee' ? { traineeId: user.id } : absenceScope(user)

  return withTransaction((client) => repo.absences(client, scope, filters))
}
export function reviewAbsence(user: AuthUser, id: number, status: Decision) {
  const scope = absenceScope(user)

  return withTransaction(async (client) => {
    const [request] = await repo.absences(client, scope, {}, id, true)

    if (!request) {
      throw new HttpError(404, 'Absence request not found.')
    }

    if (request.status !== 'Pending') {
      throw new HttpError(409, 'This request has already been reviewed.')
    }

    const excusedDays = await repo.decideAbsence(client, id, status, user.id, request.cohortId)

    if (!excusedDays) {
      throw new HttpError(409, 'This request has already been reviewed.')
    }

    // The decision, then each Absent mark it turned into Excused, like a correction
    await writeAudit(
      {
        userId: user.id,
        action: 'absence.review',
        entity: 'AbsenceRequests',
        entityId: id,
        details: { traineeId: request.traineeId, status },
      },
      client,
    )
    for (const dayId of excusedDays) {
      await writeAudit(
        {
          userId: user.id,
          action: 'attendance.correct',
          entity: 'AttendanceDays',
          entityId: dayId,
          details: {
            traineeId: request.traineeId,
            from: 'Absent',
            to: 'Excused',
            absenceRequestId: id,
          },
        },
        client,
      )
    }

    const [reviewed] = await repo.absences(client, scope, {}, id)
    return reviewed
  })
}
// Get monthly attendance for the signed-in trainee.
export async function getMyAttendance(userId: number, month: string) {
  return repo.readMyAttendance(userId, month + '-01')
}

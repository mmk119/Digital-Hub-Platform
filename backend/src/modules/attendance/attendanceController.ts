// Attendance module controller: reads the request, calls the service, sends the response.
// requireAuth runs before every route here; signedInUserId is only a safety net.

import type { Request, Response } from 'express'
import { dateSchema, parseId, parseInput } from '../../common/schemas'
import { HttpError } from '../../errors/HttpError'
import { assignedCohorts } from './attendanceRepository'
import {
  attendanceSchema,
  registerQuery,
  absenceBody,
  absenceFilters,
  decisionBody,
  holidayBody,
  holidayRange,
} from './attendanceSchema'
import {
  getDay,
  getRegister,
  saveDay,
  requestAbsence,
  listAbsences,
  reviewAbsence,
  getMyAttendance,
} from './attendanceService'
import { addHoliday, getHolidays, removeHoliday } from './holidayService'

function signedIn(req: Request) {
  if (!req.user) {
    throw new HttpError(401, 'Authentication required.')
  }
  return req.user
}

function signedInUserId(req: Request): number {
  return signedIn(req).id
}

export const attendanceController = {
  async register(req: Request, res: Response): Promise<void> {
    const { month } = parseInput(registerQuery, req.query)
    const data = await getRegister(parseId(req.params.id), month)
    res.json({ data })
  },

  async listMyCohorts(req: Request, res: Response): Promise<void> {
    const cohorts = await assignedCohorts(signedInUserId(req))
    res.json({ data: cohorts })
  },

  async getDay(req: Request, res: Response): Promise<void> {
    const day = await getDay(
      signedInUserId(req),
      parseId(req.params.id),
      parseInput(dateSchema, req.params.date),
    )
    res.json({ data: day })
  },

  async createDay(req: Request, res: Response): Promise<void> {
    const day = await saveDay(
      signedInUserId(req),
      { cohortId: parseId(req.params.id) },
      parseInput(attendanceSchema, req.body),
    )
    res.status(201).json({ data: day })
  },

  async correctDay(req: Request, res: Response): Promise<void> {
    const day = await saveDay(
      signedInUserId(req),
      { dayId: parseId(req.params.dayId) },
      parseInput(attendanceSchema, req.body),
    )
    res.json({ data: day })
  },

  async createAbsence(req: Request, res: Response): Promise<void> {
    const input = parseInput(absenceBody, req.body)
    const data = await requestAbsence(signedInUserId(req), input)
    res.status(201).json({ data })
  },

  async myAbsences(req: Request, res: Response): Promise<void> {
    const data = await listAbsences(signedIn(req))
    res.json({ data })
  },

  async staffAbsences(req: Request, res: Response): Promise<void> {
    const filters = parseInput(absenceFilters, req.query)
    const data = await listAbsences(signedIn(req), filters)
    res.json({ data })
  },

  async decideAbsence(req: Request, res: Response): Promise<void> {
    const id = parseId(req.params.id)
    const { status } = parseInput(decisionBody, req.body)
    const data = await reviewAbsence(signedIn(req), id, status)
    res.json({ data })
  },

  // Return monthly attendance for the signed-in trainee only.
  async myAttendance(req: Request, res: Response): Promise<void> {
    const { month } = parseInput(registerQuery, req.query)
    const data = await getMyAttendance(signedInUserId(req), month)
    res.json({ data })
  },

  // SCRUM-99: the holiday list for everyone signed in, changes for directors and admins
  async holidays(req: Request, res: Response): Promise<void> {
    const data = await getHolidays(parseInput(holidayRange, req.query))
    res.json({ data })
  },

  async addHoliday(req: Request, res: Response): Promise<void> {
    const data = await addHoliday(signedInUserId(req), parseInput(holidayBody, req.body))
    res.status(201).json({ data })
  },

  async removeHoliday(req: Request, res: Response): Promise<void> {
    const data = await removeHoliday(signedInUserId(req), parseInput(dateSchema, req.params.date))
    res.json({ data })
  },
}

// Attendance module controller: reads the request, calls the service, sends the response.
// requireAuth runs before every route here; signedIn is only a safety net.

import type { Request, Response } from 'express'
import { dateSchema, parseId, parseInput } from '../../common/schemas'
import { HttpError } from '../../errors/HttpError'
import { assignedCohorts } from './attendanceRepository'
import {
  absenceBody,
  absenceFilters,
  decisionBody,
  attendanceSchema,
  registerQuery,
} from './attendanceSchema'
import {
  requestAbsence,
  listAbsences,
  reviewAbsence,
  getDay,
  getRegister,
  saveDay,
} from './attendanceService'

function signedIn(req: Request) {
  if (!req.user) {
    throw new HttpError(401, 'Authentication required.')
  }
  return req.user
}

export const attendanceController = {
  async requestAbsence(req: Request, res: Response) {
    res
      .status(201)
      .json({ data: await requestAbsence(signedIn(req).id, parseInput(absenceBody, req.body)) })
  },
  async listAbsences(req: Request, res: Response) {
    res.json({ data: await listAbsences(signedIn(req), parseInput(absenceFilters, req.query)) })
  },
  async reviewAbsence(req: Request, res: Response) {
    const { status } = parseInput(decisionBody, req.body)
    res.json({ data: await reviewAbsence(signedIn(req), parseId(req.params.id), status) })
  },
  async register(req: Request, res: Response): Promise<void> {
    const { month } = parseInput(registerQuery, req.query)
    const data = await getRegister(parseId(req.params.id), month)
    res.json({ data })
  },

  async listMyCohorts(req: Request, res: Response): Promise<void> {
    const cohorts = await assignedCohorts(signedIn(req).id)
    res.json({ data: cohorts })
  },

  async getDay(req: Request, res: Response): Promise<void> {
    const day = await getDay(
      signedIn(req).id,
      parseId(req.params.id),
      parseInput(dateSchema, req.params.date),
    )
    res.json({ data: day })
  },

  async createDay(req: Request, res: Response): Promise<void> {
    const day = await saveDay(
      signedIn(req).id,
      { cohortId: parseId(req.params.id) },
      parseInput(attendanceSchema, req.body),
    )
    res.status(201).json({ data: day })
  },

  async correctDay(req: Request, res: Response): Promise<void> {
    const day = await saveDay(
      signedIn(req).id,
      { dayId: parseId(req.params.dayId) },
      parseInput(attendanceSchema, req.body),
    )
    res.json({ data: day })
  },
}

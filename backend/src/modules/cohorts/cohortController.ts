// Cohorts module controller: reads the request, calls the service, sends the response.
// No try/catch needed: Express 5 sends any error to the error handler by itself.

import type { Request, Response } from 'express'
import { HttpError } from '../../errors/HttpError'
import type { AuthUser } from '../../middleware/auth'
import { cohortService } from './cohortService'

// requireAuth runs before every cohort route; this is only a safety net
function signedInUser(req: Request): AuthUser {
  if (!req.user) {
    throw new HttpError(401, 'Authentication required.')
  }
  return req.user
}

export const cohortController = {
  async listTracks(req: Request, res: Response): Promise<void> {
    const tracks = await cohortService.listTracks(req.query)
    res.json({ data: tracks })
  },

  async getTrack(req: Request, res: Response): Promise<void> {
    const track = await cohortService.getTrack(req.params.id)
    res.json({ data: track })
  },

  async listCohorts(req: Request, res: Response): Promise<void> {
    const cohorts = await cohortService.listCohorts(signedInUser(req), req.query)
    res.json({ data: cohorts })
  },

  async getCohort(req: Request, res: Response): Promise<void> {
    const cohort = await cohortService.getCohort(req.params.id)
    res.json({ data: cohort })
  },

  async createCohort(req: Request, res: Response): Promise<void> {
    const cohort = await cohortService.createCohort(req.body)
    res.status(201).json({ data: cohort })
  },

  async updateCohort(req: Request, res: Response): Promise<void> {
    const cohort = await cohortService.updateCohort(req.params.id, req.body)
    res.json({ data: cohort })
  },

  async assignStaff(req: Request, res: Response): Promise<void> {
    const cohort = await cohortService.assignStaff(req.params.id, req.body)
    res.status(201).json({ data: cohort })
  },

  async removeStaff(req: Request, res: Response): Promise<void> {
    const cohort = await cohortService.removeStaff(req.params.id, req.params.cohortStaffId)
    res.json({ data: cohort })
  },
}

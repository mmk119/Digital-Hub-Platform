import type { Request, Response } from 'express'
import { HttpError } from '../../errors/HttpError'
import { traineeService } from './traineeService'

function currentUser(req: Request) {
  if (!req.user) throw new HttpError(401, 'Authentication required.')
  return req.user
}

export const traineeController = {
  async listTrainees(req: Request, res: Response): Promise<void> {
    const { trainees, minRate } = await traineeService.listTrainees(req.query, currentUser(req))
    // minRate sits next to the list, so the page labels its filter with the real minimum
    res.json({ data: trainees, minRate })
  },

  async getTrainee(req: Request, res: Response): Promise<void> {
    const data = await traineeService.getTrainee(req.params.id, currentUser(req))
    res.json({ data })
  },

  async createTrainee(req: Request, res: Response): Promise<void> {
    const data = await traineeService.createTrainee(req.body, currentUser(req))
    res.status(201).json({ data })
  },

  async updateEnrollment(req: Request, res: Response): Promise<void> {
    const data = await traineeService.updateEnrollment(req.params.id, req.body, currentUser(req))
    res.json({ data })
  },
}

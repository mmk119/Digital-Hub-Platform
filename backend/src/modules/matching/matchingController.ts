// Matching module controller: reads the request, calls the service, sends the response.
// No try/catch needed: Express 5 sends any error to the error handler by itself.

import type { Request, Response } from 'express'
import { HttpError } from '../../errors/HttpError'
import { sendStoredPdf } from '../../utils/upload'
import { matchingService } from './matchingService'

export const matchingController = {
  async getMatches(req: Request, res: Response): Promise<void> {
    const list = await matchingService.getMatches(req.params.id)
    res.json({ data: list })
  },

  async runMatching(req: Request, res: Response): Promise<void> {
    // requireAuth runs first; this is only a safety net
    if (!req.user) {
      throw new HttpError(401, 'Authentication required.')
    }

    const result = await matchingService.runMatching(req.params.id, req.user)
    res.json({ data: result })
  },

  async changeStatus(req: Request, res: Response): Promise<void> {
    const list = await matchingService.changeStatus(req.params.id, req.body)
    res.json({ data: list })
  },

  async addTrainee(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw new HttpError(401, 'Authentication required.')
    }

    const list = await matchingService.addTrainee(req.params.id, req.body, req.user)
    res.status(201).json({ data: list })
  },

  async findAddable(req: Request, res: Response): Promise<void> {
    const found = await matchingService.findAddable(req.params.id, req.query)
    res.json({ data: found })
  },

  async getProfile(req: Request, res: Response): Promise<void> {
    const profile = await matchingService.getProfile(req.params.id, req.params.traineeId)
    res.json({ data: profile })
  },

  async downloadCv(req: Request, res: Response): Promise<void> {
    const file = await matchingService.cvFile(req.params.id, req.params.traineeId)
    await sendStoredPdf(res, file.path, file.fileName)
  },

  async sendList(req: Request, res: Response): Promise<void> {
    const sent = await matchingService.sendList(req.params.id, req.body)
    res.json({ data: sent })
  },
}

// Matching module controller: reads the request, calls the service, sends the response.
// No try/catch needed: Express 5 sends any error to the error handler by itself.

import type { Request, Response } from 'express'
import { HttpError } from '../../errors/HttpError'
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
}

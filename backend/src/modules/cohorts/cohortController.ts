// Cohorts module controller: reads the request, calls the service, sends the response.
// No try/catch needed: Express 5 sends any error to the error handler by itself.

import type { Request, Response } from 'express'
import { cohortService } from './cohortService'

export const cohortController = {
  async listTracks(req: Request, res: Response): Promise<void> {
    const tracks = await cohortService.listTracks(req.query)
    res.json({ data: tracks })
  },

  async getTrack(req: Request, res: Response): Promise<void> {
    const track = await cohortService.getTrack(req.params.id)
    res.json({ data: track })
  },
}

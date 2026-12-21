import type { Request, Response } from 'express'
import * as placementService from './placementService'

export const placementController = {
  async getPlacementOverview(req: Request, res: Response): Promise<void> {
    const overview = await placementService.getPlacementOverview(req.query)

    res.json({ data: overview })
  },

  async updatePlacementOutcome(req: Request, res: Response): Promise<void> {
    const placement = await placementService.updatePlacementOutcome(req.params.id, req.body)

    res.json({ data: placement })
  },
}

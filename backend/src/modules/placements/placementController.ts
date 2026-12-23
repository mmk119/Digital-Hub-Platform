import type { Request, Response } from 'express'
import * as placementService from './placementService'

export const placementController = {
  async getTraineeHome(req: Request, res: Response): Promise<void> {
    res.json({ data: await placementService.getTraineeHome(req.user!.id) })
  },
  async getSentMatches(req: Request, res: Response): Promise<void> {
    res.json({ data: await placementService.getSentMatches(req.params.id) })
  },
  async answerMatch(req: Request, res: Response): Promise<void> {
    res.json({ data: await placementService.answerMatch(req.params.id, req.body, req.user!.id) })
  },
  async getPlacementOverview(req: Request, res: Response): Promise<void> {
    const overview = await placementService.getPlacementOverview(req.query)

    res.json({ data: overview })
  },

  async updatePlacementOutcome(req: Request, res: Response): Promise<void> {
    const placement = await placementService.updatePlacementOutcome(
      req.params.id,
      req.body,
      req.user!.id,
    )

    res.json({ data: placement })
  },
}

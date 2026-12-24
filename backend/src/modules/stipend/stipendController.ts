import type { Request, Response } from 'express'
import { stipendService } from './stipendService'

export const stipendController = {
  async mine(req: Request, res: Response): Promise<void> {
    const data = await stipendService.getMine(req.user!, req.query)
    res.set('Cache-Control', 'private, no-store').json({ data })
  },
  async forTrainee(req: Request, res: Response): Promise<void> {
    const data = await stipendService.getForTrainee(req.params.id, req.user!, req.query)
    res.set('Cache-Control', 'private, no-store').json({ data })
  },
}

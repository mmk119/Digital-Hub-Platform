// Overview module controller: the first page of the director and the admin
import type { Request, Response } from 'express'
import { HttpError } from '../../errors/HttpError'
import { overviewService } from './overviewService'

export const overviewController = {
  async get(req: Request, res: Response): Promise<void> {
    if (!req.user) {
      throw new HttpError(401, 'Authentication required.')
    }

    // Trainee names and attendance: never kept by a shared cache
    res.set('Cache-Control', 'private, no-store')
    res.json({ data: await overviewService.getOverview(req.user.role) })
  },
}

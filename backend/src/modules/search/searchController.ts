// Search module controller: reads the request, calls the service, sends the response.

import type { Request, Response } from 'express'
import { HttpError } from '../../errors/HttpError'
import { search } from './searchService'

export const searchController = {
  async search(req: Request, res: Response): Promise<void> {
    // requireAuth runs first; this is only a safety net
    if (!req.user) {
      throw new HttpError(401, 'Authentication required.')
    }

    const results = await search(req.query, req.user)
    res.json({ data: results })
  },
}

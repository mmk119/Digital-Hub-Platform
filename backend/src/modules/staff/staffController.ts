// Staff module controller: reads the request, calls the service, sends the response.
// requireAuth runs before every route here; signedInUser is only a safety net.

import type { Request, Response } from 'express'
import { HttpError } from '../../errors/HttpError'
import type { AuthUser } from '../../middleware/auth'
import { staffService } from './staffService'

function signedInUser(req: Request): AuthUser {
  if (!req.user) {
    throw new HttpError(401, 'Authentication required.')
  }
  return req.user
}

export const staffController = {
  async list(req: Request, res: Response): Promise<void> {
    const staff = await staffService.list(req.query)
    res.json({ data: staff })
  },

  async get(req: Request, res: Response): Promise<void> {
    const member = await staffService.get(req.params.id)
    res.json({ data: member })
  },

  async create(req: Request, res: Response): Promise<void> {
    const member = await staffService.create(signedInUser(req), req.body)
    res.status(201).json({ data: member })
  },

  async update(req: Request, res: Response): Promise<void> {
    const member = await staffService.update(signedInUser(req), req.params.id, req.body)
    res.json({ data: member })
  },

  async setStatus(req: Request, res: Response): Promise<void> {
    const member = await staffService.setStatus(signedInUser(req), req.params.id, req.body)
    res.json({ data: member })
  },
}

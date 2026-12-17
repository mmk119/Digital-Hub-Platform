// Trainees module: Handles profile requests and private CV transfers.
import type { Request, Response } from 'express'
import { parseId } from '../../common/schemas'
import { HttpError } from '../../errors/HttpError'
import { sendStoredPdf } from '../../utils/upload'
import { profileService } from './profileService'

function currentUser(req: Request) {
  if (!req.user) throw new HttpError(401, 'Authentication required.')
  return req.user
}

export const profileController = {
  async get(req: Request, res: Response) {
    res.json({ data: await profileService.get(currentUser(req).id) })
  },

  async update(req: Request, res: Response) {
    res.json({ data: await profileService.update(currentUser(req).id, req.body) })
  },

  async upload(req: Request, res: Response) {
    const user = currentUser(req)
    const id = req.params.id === undefined ? user.id : parseId(req.params.id, 'Trainee id')
    res.json({ data: await profileService.upload(user, id, req.file) })
  },

  async download(req: Request, res: Response) {
    const id = parseId(req.params.id, 'Trainee id')
    const path = await profileService.download(currentUser(req), id)
    await sendStoredPdf(res, path, 'CV.pdf')
  },
}

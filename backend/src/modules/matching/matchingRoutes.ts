// Matching module routes (SCRUM-34, SCRUM-35, SCRUM-36). Only the director and a lead trainer
// match trainees, edit the list and send it.
// Paths are full (after /api), next to the hiring request routes.

import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { HttpError } from '../../errors/HttpError'
import { requireLeadTrainer } from '../../middleware/access'
import { requireAuth, requireRole } from '../../middleware/auth'
import { matchingController } from './matchingController'

// Each run calls OpenAI, which costs money: 20 runs per 15 minutes from one address is plenty
const runLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(new HttpError(429, 'Too many matching runs. Wait 15 minutes and try again.'))
  },
})

const leadOnly = [requireAuth, requireRole('Director', 'Trainer'), requireLeadTrainer]

export const matchingRoutes: Router = Router()

matchingRoutes.get('/hiring-requests/:id/matches', ...leadOnly, matchingController.getMatches)
matchingRoutes.post(
  '/hiring-requests/:id/matching/run',
  ...leadOnly,
  runLimit,
  matchingController.runMatching,
)

// SCRUM-35: the lead edits the list and reads each trainee's CV
matchingRoutes.post('/hiring-requests/:id/matches', ...leadOnly, matchingController.addTrainee)
matchingRoutes.patch('/matches/:id', ...leadOnly, matchingController.changeStatus)
matchingRoutes.get('/hiring-requests/:id/trainees', ...leadOnly, matchingController.findAddable)
matchingRoutes.get(
  '/hiring-requests/:id/trainees/:traineeId',
  ...leadOnly,
  matchingController.getProfile,
)
matchingRoutes.get(
  '/hiring-requests/:id/trainees/:traineeId/cv',
  ...leadOnly,
  matchingController.downloadCv,
)

// SCRUM-36: the lead sends the final list to the employment officer
matchingRoutes.post('/hiring-requests/:id/matching/send', ...leadOnly, matchingController.sendList)

// Matching module routes (SCRUM-34). Only the director and a lead trainer match trainees.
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

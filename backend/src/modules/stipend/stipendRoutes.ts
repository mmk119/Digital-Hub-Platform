import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth'
import { stipendController } from './stipendController'

export const stipendRoutes: Router = Router()

stipendRoutes.get('/me/stipend', requireAuth, requireRole('Trainee'), stipendController.mine)
stipendRoutes.get(
  '/trainees/:id/stipend',
  requireAuth,
  requireRole('Director', 'Admin', 'Trainer'),
  stipendController.forTrainee,
)

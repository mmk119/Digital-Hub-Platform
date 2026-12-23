import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth'
import { placementController } from './placementController'

export const placementRoutes: Router = Router()

const placementAccess = [requireAuth, requireRole('Director', 'EmploymentOfficer')]

placementRoutes.get(
  '/placements/overview',
  ...placementAccess,
  placementController.getPlacementOverview,
)

placementRoutes.put(
  '/placements/:id',
  ...placementAccess,
  placementController.updatePlacementOutcome,
)
placementRoutes.get(
  '/hiring-requests/:id/sent-matches',
  ...placementAccess,
  placementController.getSentMatches,
)
placementRoutes.patch('/matches/:id/answer', ...placementAccess, placementController.answerMatch)

// No trainee id is accepted from the URL or query string.
placementRoutes.get(
  '/me/home',
  requireAuth,
  requireRole('Trainee'),
  placementController.getTraineeHome,
)

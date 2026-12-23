// Exports module routes (SCRUM-38). Each file has the same access as the page it comes from:
//   the register: the director, the admin, and a trainer for their own cohorts (else 404)
//   the placement overview: the director and the employment officer

import { Router } from 'express'
import { requireCohortStaff } from '../../middleware/access'
import { requireAuth, requireRole } from '../../middleware/auth'
import { exportController } from './exportController'

export const exportRoutes: Router = Router()

exportRoutes.get(
  '/cohorts/:id/register/export',
  requireAuth,
  requireCohortStaff(),
  exportController.register,
)

exportRoutes.get(
  '/placements/overview/export',
  requireAuth,
  requireRole('Director', 'EmploymentOfficer'),
  exportController.placements,
)

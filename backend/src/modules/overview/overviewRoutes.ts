// Overview module routes (SCRUM-95): how The Digital Hub is doing today.
// The director and the admin only; the admin gets the hiring and placement parts as null.

import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth'
import { overviewController } from './overviewController'

export const overviewRoutes: Router = Router()

overviewRoutes.get(
  '/overview',
  requireAuth,
  requireRole('Director', 'Admin'),
  overviewController.get,
)

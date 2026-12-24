// Search module routes (SCRUM-96): the top bar search. Staff only, a trainee gets 403.

import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth'
import { searchController } from './searchController'

export const searchRoutes: Router = Router()

searchRoutes.get(
  '/search',
  requireAuth,
  requireRole('Director', 'Admin', 'Trainer', 'EmploymentOfficer'),
  searchController.search,
)

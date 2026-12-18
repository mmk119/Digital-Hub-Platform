// Staff module routes: only the director and the admin manage staff accounts.

import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth'
import { staffController } from './staffController'

export const staffRoutes: Router = Router()

const managers = [requireAuth, requireRole('Director', 'Admin')]

staffRoutes.get('/staff', ...managers, staffController.list)
staffRoutes.get('/staff/:id', ...managers, staffController.get)
staffRoutes.post('/staff', ...managers, staffController.create)
staffRoutes.put('/staff/:id', ...managers, staffController.update)
staffRoutes.patch('/staff/:id/status', ...managers, staffController.setStatus)

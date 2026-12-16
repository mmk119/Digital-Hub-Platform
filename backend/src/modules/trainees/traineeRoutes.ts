import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth'
import { traineeController } from './traineeController'

export const traineeRoutes: Router = Router()

const canRead = requireRole('Director', 'Admin', 'Trainer')
const canWrite = requireRole('Director', 'Admin')

traineeRoutes.get('/trainees', requireAuth, canRead, traineeController.listTrainees)
traineeRoutes.get('/trainees/:id', requireAuth, canRead, traineeController.getTrainee)
traineeRoutes.post('/trainees', requireAuth, canWrite, traineeController.createTrainee)
traineeRoutes.patch(
  '/trainees/:id/enrollment',
  requireAuth,
  canWrite,
  traineeController.updateEnrollment,
)

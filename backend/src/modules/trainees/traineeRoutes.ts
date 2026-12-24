import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth'
import { pdfUpload } from '../../utils/upload'
import { profileController } from './profileController'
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

const self = requireRole('Trainee')
const uploadForTrainee = requireRole('Director', 'Admin', 'Trainer')
traineeRoutes.get('/me/profile', requireAuth, self, profileController.get)
traineeRoutes.put('/me/profile', requireAuth, self, profileController.update)
traineeRoutes.post('/me/cv', requireAuth, self, pdfUpload('cv'), profileController.upload)
traineeRoutes.post(
  '/trainees/:id/cv',
  requireAuth,
  uploadForTrainee,
  pdfUpload('cv'),
  profileController.upload,
)
// Every role may ask: the service decides whose CV each one can open
traineeRoutes.get('/trainees/:id/cv', requireAuth, profileController.download)

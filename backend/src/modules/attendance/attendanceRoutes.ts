// Attendance module routes: only trainers of the cohort take its attendance.
// requireCohortStaff answers 404 for another trainer's cohort, like the other modules.

import { Router } from 'express'
import { requireCohortStaff } from '../../middleware/access'
import { requireAuth, requireRole } from '../../middleware/auth'
import { attendanceController } from './attendanceController'

export const attendanceRoutes: Router = Router()

const trainer = [requireAuth, requireRole('Trainer')]

attendanceRoutes.get('/me/attendance-cohorts', ...trainer, attendanceController.listMyCohorts)
attendanceRoutes.get(
  '/cohorts/:id/attendance-days/:date',
  ...trainer,
  requireCohortStaff(),
  attendanceController.getDay,
)
attendanceRoutes.post(
  '/cohorts/:id/attendance-days',
  ...trainer,
  requireCohortStaff(),
  attendanceController.createDay,
)
attendanceRoutes.put('/attendance-days/:dayId', ...trainer, attendanceController.correctDay)

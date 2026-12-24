// Attendance routes: assigned trainers take attendance and cohort staff read registers.
// requireCohortStaff answers 404 for another trainer's cohort, like the other modules.

import { Router } from 'express'
import { requireCohortStaff } from '../../middleware/access'
import { requireAuth, requireRole } from '../../middleware/auth'
import { attendanceController } from './attendanceController'

export const attendanceRoutes: Router = Router()

const trainer = [requireAuth, requireRole('Trainer')]
const trainee = [requireAuth, requireRole('Trainee')]
const staff = [requireAuth, requireRole('Director', 'Admin', 'Trainer')]
const office = [requireAuth, requireRole('Director', 'Admin')]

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

attendanceRoutes.get(
  '/cohorts/:id/register',
  requireAuth,
  requireCohortStaff(),
  attendanceController.register,
)
attendanceRoutes.post('/me/absence-requests', ...trainee, attendanceController.createAbsence)

attendanceRoutes.get('/me/absence-requests', ...trainee, attendanceController.myAbsences)
attendanceRoutes.get('/absence-requests', ...staff, attendanceController.staffAbsences)

attendanceRoutes.patch('/absence-requests/:id', ...staff, attendanceController.decideAbsence)
// Allow trainees to view their own monthly attendance.
attendanceRoutes.get('/me/attendance', ...trainee, attendanceController.myAttendance)

// SCRUM-99: everyone signed in reads the holidays, only directors and admins change them
attendanceRoutes.get('/holidays', requireAuth, attendanceController.holidays)
attendanceRoutes.post('/holidays', ...office, attendanceController.addHoliday)
attendanceRoutes.delete('/holidays/:date', ...office, attendanceController.removeHoliday)

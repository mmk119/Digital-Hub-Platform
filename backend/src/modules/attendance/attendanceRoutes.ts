// Attendance module: all routes require a trainer assigned to the cohort.
import { Router } from 'express'
import { dateSchema, parseId, parseInput } from '../../common/schemas'
import { requireAuth, requireRole } from '../../middleware/auth'
import { assignedCohorts } from './attendanceRepository'
import { attendanceSchema } from './attendanceSchema'
import { getDay, saveDay } from './attendanceService'

export const attendanceRoutes: Router = Router()
const trainer = [requireAuth, requireRole('Trainer')]

attendanceRoutes.get('/me/attendance-cohorts', ...trainer, async (req, res) => {
  res.json({ data: await assignedCohorts(req.user!.id) })
})
attendanceRoutes.get('/cohorts/:id/attendance-days/:date', ...trainer, async (req, res) => {
  const data = await getDay(
    req.user!.id,
    parseId(req.params.id),
    parseInput(dateSchema, req.params.date),
  )
  res.json({ data })
})
attendanceRoutes.post('/cohorts/:id/attendance-days', ...trainer, async (req, res) => {
  const data = await saveDay(
    req.user!.id,
    { cohortId: parseId(req.params.id) },
    parseInput(attendanceSchema, req.body),
  )
  res.status(201).json({ data })
})
attendanceRoutes.put('/attendance-days/:dayId', ...trainer, async (req, res) => {
  const data = await saveDay(
    req.user!.id,
    { dayId: parseId(req.params.dayId) },
    parseInput(attendanceSchema, req.body),
  )
  res.json({ data })
})

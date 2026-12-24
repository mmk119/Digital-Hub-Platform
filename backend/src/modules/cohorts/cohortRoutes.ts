// Cohorts module routes: every URL of the module, and who is allowed to call it.
// Paths are full (after /api), so one module can serve /tracks, /cohorts and /enrollments.

import { Router } from 'express'
import { requireCohortStaff } from '../../middleware/access'
import { requireAuth, requireRole } from '../../middleware/auth'
import { cohortController } from './cohortController'

export const cohortRoutes: Router = Router()

// The director writes; the admin and trainers read (a trainer only their own cohorts)
const readers = [requireAuth, requireRole('Director', 'Admin', 'Trainer')]
const director = [requireAuth, requireRole('Director')]

// Every signed in role can read the tracks (401 without a user)
cohortRoutes.get('/tracks', requireAuth, cohortController.listTracks)
cohortRoutes.get('/tracks/:id', requireAuth, cohortController.getTrack)

cohortRoutes.get('/cohorts', ...readers, cohortController.listCohorts)
cohortRoutes.get('/cohorts/:id', ...readers, requireCohortStaff(), cohortController.getCohort)
cohortRoutes.post('/cohorts', ...director, cohortController.createCohort)
cohortRoutes.put('/cohorts/:id', ...director, cohortController.updateCohort)
cohortRoutes.post('/cohorts/:id/staff', ...director, cohortController.assignStaff)
cohortRoutes.delete('/cohorts/:id/staff/:cohortStaffId', ...director, cohortController.removeStaff)

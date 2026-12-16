// Cohorts module routes: every URL of the module, and who is allowed to call it.
// Paths are full (after /api), so one module can serve /tracks, /cohorts and /enrollments.

import { Router } from 'express'
import { requireAuth } from '../../middleware/auth'
import { cohortController } from './cohortController'

export const cohortRoutes: Router = Router()

// Every signed in role can read the tracks (401 without a user)
cohortRoutes.get('/tracks', requireAuth, cohortController.listTracks)
cohortRoutes.get('/tracks/:id', requireAuth, cohortController.getTrack)

import { Router } from 'express'
import { attendanceRoutes } from './modules/attendance/attendanceRoutes'
import { authRoutes } from './modules/auth/authRoutes'
import { cohortRoutes } from './modules/cohorts/cohortRoutes'
import { staffRoutes } from './modules/staff/staffRoutes'
import { traineeRoutes } from './modules/trainees/traineeRoutes'

export const routes: Router = Router()

// One line per feature module, ex: routes.use(companyRoutes)
routes.use(authRoutes)
routes.use(cohortRoutes)
routes.use(traineeRoutes)
routes.use(staffRoutes)
routes.use(attendanceRoutes)

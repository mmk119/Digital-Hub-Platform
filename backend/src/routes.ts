import { Router } from 'express'
import { attendanceRoutes } from './modules/attendance/attendanceRoutes'
import { authRoutes } from './modules/auth/authRoutes'
import { cohortRoutes } from './modules/cohorts/cohortRoutes'
import { companyRoutes } from './modules/companies/companyRoutes'
import { traineeRoutes } from './modules/trainees/traineeRoutes'

export const routes: Router = Router()

routes.use(authRoutes)
routes.use(cohortRoutes)
routes.use(traineeRoutes)
routes.use(attendanceRoutes)
routes.use(companyRoutes)

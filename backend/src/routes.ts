import { Router } from 'express'
import { attendanceRoutes } from './modules/attendance/attendanceRoutes'
import { authRoutes } from './modules/auth/authRoutes'
import { cohortRoutes } from './modules/cohorts/cohortRoutes'
import { exportRoutes } from './modules/exports/exportRoutes'
import { overviewRoutes } from './modules/overview/overviewRoutes'
import { companyRoutes } from './modules/companies/companyRoutes'
import { matchingRoutes } from './modules/matching/matchingRoutes'
import { staffRoutes } from './modules/staff/staffRoutes'
import { traineeRoutes } from './modules/trainees/traineeRoutes'
import { placementRoutes } from './modules/placements/placementRoutes'
import { searchRoutes } from './modules/search/searchRoutes'
import { stipendRoutes } from './modules/stipend/stipendRoutes'

export const routes: Router = Router()

routes.use(authRoutes)
routes.use(cohortRoutes)
routes.use(traineeRoutes)
routes.use(staffRoutes)
routes.use(attendanceRoutes)
routes.use(companyRoutes)
routes.use(matchingRoutes)
routes.use(placementRoutes)
routes.use(searchRoutes)
routes.use(exportRoutes)
routes.use(overviewRoutes)
routes.use(stipendRoutes)

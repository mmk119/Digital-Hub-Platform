import { Router } from 'express'
import { cohortRoutes } from './modules/cohorts/cohortRoutes'
import { traineeRoutes } from './modules/trainees/traineeRoutes'
import { companyRoutes } from './modules/companies/companyRoutes'

export const routes: Router = Router()

// One line per feature module, ex: routes.use(companyRoutes)
routes.use(cohortRoutes)
routes.use(traineeRoutes)
routes.use(companyRoutes)

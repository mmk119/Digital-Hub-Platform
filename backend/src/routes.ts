import { Router } from 'express'
import { cohortRoutes } from './modules/cohorts/cohortRoutes'

export const routes: Router = Router()

// One line per feature module, ex: routes.use(companyRoutes)
routes.use(cohortRoutes)

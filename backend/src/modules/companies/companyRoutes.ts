import { Router } from 'express'
import { requireAuth, requireRole } from '../../middleware/auth'
import { companyController } from './companyController'

export const companyRoutes: Router = Router()

companyRoutes.get(
  '/companies',
  requireAuth,
  requireRole('Director', 'Admin', 'EmploymentOfficer'),
  companyController.listCompanies,
)

companyRoutes.get(
  '/companies/:id',
  requireAuth,
  requireRole('Director', 'Admin', 'EmploymentOfficer'),
  companyController.getCompanyProfile,
)

companyRoutes.post(
  '/companies',
  requireAuth,
  requireRole('Director', 'EmploymentOfficer'),
  companyController.createCompany,
)

companyRoutes.put(
  '/companies/:id',
  requireAuth,
  requireRole('Director', 'EmploymentOfficer'),
  companyController.updateCompany,
)

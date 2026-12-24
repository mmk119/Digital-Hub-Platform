import { Router } from 'express'
import type { RequestHandler } from 'express'
import { HttpError } from '../../errors/HttpError'
import { isLeadTrainer } from '../../middleware/access'
import { requireAuth, requireRole } from '../../middleware/auth'
import { pdfUpload } from '../../utils/upload'
import { companyController } from './companyController'

export const companyRoutes: Router = Router()

// Hiring requests are visible to the director, employment officer and lead trainers.
const requireHiringRequestAccess: RequestHandler = async (req, _res, next): Promise<void> => {
  const user = req.user

  if (!user) {
    throw new HttpError(401, 'Authentication required.')
  }

  if (user.role === 'Director' || user.role === 'EmploymentOfficer') {
    return next()
  }

  if (user.role === 'Trainer' && (await isLeadTrainer(user.id))) {
    return next()
  }

  throw new HttpError(403, "You don't have access to this.")
}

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

companyRoutes.get(
  '/hiring-requests',
  requireAuth,
  requireHiringRequestAccess,
  companyController.listHiringRequests,
)

companyRoutes.get(
  '/hiring-requests/:id',
  requireAuth,
  requireHiringRequestAccess,
  companyController.getHiringRequest,
)

companyRoutes.post(
  '/hiring-requests',
  requireAuth,
  requireRole('Director', 'EmploymentOfficer'),
  pdfUpload('jd'),
  companyController.createHiringRequest,
)

companyRoutes.patch(
  '/hiring-requests/:id/status',
  requireAuth,
  requireRole('Director', 'EmploymentOfficer'),
  companyController.updateHiringRequestStatus,
)

companyRoutes.get(
  '/hiring-requests/:id/jd',
  requireAuth,
  requireHiringRequestAccess,
  companyController.getHiringRequestJd,
)

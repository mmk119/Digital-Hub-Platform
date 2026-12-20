import type { Request, Response } from 'express'
import { sendStoredPdf } from '../../utils/upload'
import * as companyService from './companyService'

export const companyController = {
  async listCompanies(req: Request, res: Response): Promise<void> {
    const companies = await companyService.getCompanies(req.query)

    res.json({ data: companies })
  },

  async getCompanyProfile(req: Request, res: Response): Promise<void> {
    const company = await companyService.getCompanyProfile(req.params.id)

    res.json({ data: company })
  },

  async createCompany(req: Request, res: Response): Promise<void> {
    const company = await companyService.createCompany(req.body, req.user!.id)

    res.status(201).json({ data: company })
  },

  async updateCompany(req: Request, res: Response): Promise<void> {
    const company = await companyService.updateCompany(req.params.id, req.body)

    res.json({ data: company })
  },

  async listHiringRequests(req: Request, res: Response): Promise<void> {
    const requests = await companyService.getHiringRequests(req.query)

    res.json({ data: requests })
  },

  async getHiringRequest(req: Request, res: Response): Promise<void> {
    const request = await companyService.getHiringRequest(req.params.id)

    res.json({ data: request })
  },

  async createHiringRequest(req: Request, res: Response): Promise<void> {
    const request = await companyService.createHiringRequest(req.body, req.user!.id, req.file)

    res.status(201).json({ data: request })
  },

  async updateHiringRequestStatus(req: Request, res: Response): Promise<void> {
    const request = await companyService.updateHiringRequestStatus(req.params.id, req.body)

    res.json({ data: request })
  },

  async getHiringRequestJd(req: Request, res: Response): Promise<void> {
    const path = await companyService.getHiringRequestJd(req.params.id)

    await sendStoredPdf(res, path, 'JD.pdf')
  },
}

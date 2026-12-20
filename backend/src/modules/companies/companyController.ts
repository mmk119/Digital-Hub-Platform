import type { Request, Response } from 'express'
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
}

import { parseId, parseInput } from '../../common/schemas'
import { HttpError } from '../../errors/HttpError'
import { companyBodySchema, companyQuerySchema } from './companySchema'
import * as companyRepository from './companyRepository'

export async function getCompanies(query: unknown) {
  const filters = parseInput(companyQuerySchema, query)

  return companyRepository.findCompanies(filters)
}

export async function getCompanyProfile(rawId: unknown) {
  const id = parseId(rawId)

  const company = await companyRepository.findCompanyById(id)

  if (!company) {
    throw new HttpError(404, 'Company not found.')
  }

  const [hiringRequests, placements] = await Promise.all([
    companyRepository.findCompanyHiringRequests(id),
    companyRepository.findCompanyPlacements(id),
  ])

  return {
    ...company,
    placedCount: placements.length,
    keptCount: placements.filter((placement) => placement.outcome === 'Kept').length,
    hiringRequests,
    placements,
  }
}

export async function createCompany(input: unknown, createdBy: number) {
  const body = parseInput(companyBodySchema, input)

  return companyRepository.createCompany(body, createdBy)
}

export async function updateCompany(rawId: unknown, input: unknown) {
  const id = parseId(rawId)
  const body = parseInput(companyBodySchema, input)

  const company = await companyRepository.updateCompany(id, body)

  if (!company) {
    throw new HttpError(404, 'Company not found.')
  }

  return company
}

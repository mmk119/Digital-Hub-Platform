import { http, HttpResponse } from 'msw'
import type {
  Company,
  CompanyBody,
  CompanyHiringRequest,
  CompanyListItem,
  CompanyPlacement,
  CompanyProfile,
} from '../pages/companies/types'

const seedCompanies: Company[] = [
  {
    companyId: 1,
    companyName: 'Cedar Code Studio',
    description: 'A software development company building web applications.',
    field: 'Software Development',
    location: 'Beirut',
    contactName: 'Ahmad Khalil',
    contactRole: 'Technical Manager',
    contactPhone: '+961 70 123 456',
    contactEmail: 'ahmad@cedarcode.test',
    createdBy: 9,
    createdAt: '2026-11-01T09:00:00',
  },
  {
    companyId: 2,
    companyName: 'Phoenician Pay',
    description: 'A financial technology company building digital payment solutions.',
    field: 'Fintech',
    location: 'Beirut',
    contactName: 'Sara Hassan',
    contactRole: 'HR Manager',
    contactPhone: '+961 71 234 567',
    contactEmail: 'sara@phoenicianpay.test',
    createdBy: 9,
    createdAt: '2026-11-02T09:00:00',
  },
  {
    companyId: 3,
    companyName: 'Tyre Tech Labs',
    description: 'A technology company developing software products.',
    field: 'Software Development',
    location: 'Tyre',
    contactName: 'Omar Ali',
    contactRole: 'Team Lead',
    contactPhone: null,
    contactEmail: 'omar@tyretech.test',
    createdBy: 9,
    createdAt: '2026-11-03T09:00:00',
  },
  {
    companyId: 4,
    companyName: 'Bekaa AgriTech',
    description: null,
    field: 'Agritech',
    location: 'Bekaa',
    contactName: 'Nour Ibrahim',
    contactRole: null,
    contactPhone: null,
    contactEmail: null,
    createdBy: 9,
    createdAt: '2026-11-04T09:00:00',
  },
]

const hiringRequests: (CompanyHiringRequest & { companyId: number })[] = [
  {
    companyId: 1,
    hiringRequestId: 1,
    roleTitle: 'Frontend developer',
    developersNeeded: 2,
    deadline: '2026-12-30',
    status: 'Closed',
    createdAt: '2026-11-05T09:00:00',
  },
  {
    companyId: 2,
    hiringRequestId: 2,
    roleTitle: 'Backend developer',
    developersNeeded: 2,
    deadline: '2026-12-31',
    status: 'Open',
    createdAt: '2026-11-06T09:00:00',
  },
]

const seedPlacements: (CompanyPlacement & { companyId: number })[] = [
  {
    companyId: 1,
    placementId: 1,
    traineeId: 10,
    traineeName: 'Mohammad Kassem',
    hiringRequestId: 1,
    roleTitle: 'Frontend developer',
    startDate: '2026-11-10',
    endDate: '2026-12-10',
    outcome: 'Kept',
  },
  {
    companyId: 1,
    placementId: 2,
    traineeId: 12,
    traineeName: 'Jeneen Abou Laila',
    hiringRequestId: 1,
    roleTitle: 'Frontend developer',
    startDate: '2026-12-01',
    endDate: null,
    outcome: 'InInternship',
  },
]

let companies = seedCompanies.map((company) => ({ ...company }))
let placements = structuredClone(seedPlacements)

export function getMockCompanyPlacements() {
  return placements
}

// Restore the original companies before running another test.
export function resetCompanyMocks() {
  companies = seedCompanies.map((company) => ({ ...company }))
  placements = structuredClone(seedPlacements)
}

function toListItem(company: Company): CompanyListItem {
  const companyPlacements = placements.filter(
    (placement) => placement.companyId === company.companyId,
  )

  return {
    ...company,
    placedCount: companyPlacements.length,
    keptCount: companyPlacements.filter((placement) => placement.outcome === 'Kept').length,
  }
}

function toProfile(company: Company): CompanyProfile {
  return {
    ...toListItem(company),
    hiringRequests: hiringRequests
      .filter((request) => request.companyId === company.companyId)
      .map(({ companyId: _companyId, ...request }) => request),
    placements: placements
      .filter((placement) => placement.companyId === company.companyId)
      .map(({ companyId: _companyId, ...placement }) => placement),
  }
}

function validateBody(body: CompanyBody) {
  const details: { field: string; message: string }[] = []

  if (!body.companyName?.trim()) {
    details.push({
      field: 'companyName',
      message: 'Company name is required.',
    })
  }

  if (!body.contactName?.trim()) {
    details.push({
      field: 'contactName',
      message: 'Contact name is required.',
    })
  }

  if (!body.contactEmail?.trim()) {
    details.push({
      field: 'contactEmail',
      message: 'Contact email is required.',
    })
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.contactEmail.trim())) {
    details.push({
      field: 'contactEmail',
      message: 'Enter a valid email address.',
    })
  }

  if (body.contactPhone && !/^\+?[0-9 ]{6,30}$/.test(body.contactPhone.trim())) {
    details.push({
      field: 'contactPhone',
      message: 'Enter a valid phone number.',
    })
  }

  return details
}

function companyFields(body: CompanyBody) {
  return {
    companyName: body.companyName.trim(),
    description: body.description?.trim() || null,
    field: body.field?.trim() || null,
    location: body.location?.trim() || null,
    contactName: body.contactName.trim(),
    contactRole: body.contactRole?.trim() || null,
    contactPhone: body.contactPhone?.trim() || null,
    contactEmail: body.contactEmail.trim().toLowerCase(),
  }
}

function duplicateName(name: string, excludeId?: number) {
  return companies.some(
    (company) =>
      company.companyName.toLowerCase() === name.trim().toLowerCase() &&
      company.companyId !== excludeId,
  )
}

export const companyHandlers = [
  http.get('*/api/companies', ({ request }) => {
    const url = new URL(request.url)
    const search = url.searchParams.get('search')?.trim().toLowerCase()
    const field = url.searchParams.get('field')?.trim().toLowerCase()

    const data = companies
      .filter(
        (company) =>
          (!search || company.companyName.toLowerCase().includes(search)) &&
          (!field || company.field?.toLowerCase() === field),
      )
      .map(toListItem)
      .sort((first, second) => first.companyName.localeCompare(second.companyName))

    return HttpResponse.json({ data })
  }),

  http.get('*/api/companies/:id', ({ params }) => {
    const company = companies.find((item) => String(item.companyId) === params.id)

    if (!company) {
      return HttpResponse.json({ error: 'Company not found.' }, { status: 404 })
    }

    return HttpResponse.json({ data: toProfile(company) })
  }),

  http.post('*/api/companies', async ({ request }) => {
    const body = (await request.json()) as CompanyBody
    const details = validateBody(body)

    if (details.length) {
      return HttpResponse.json({ error: 'Validation failed.', details }, { status: 400 })
    }

    if (duplicateName(body.companyName)) {
      return HttpResponse.json(
        { error: 'A company with this name already exists.' },
        { status: 409 },
      )
    }

    const data: Company = {
      companyId: Math.max(0, ...companies.map((company) => company.companyId)) + 1,
      ...companyFields(body),
      createdBy: 9,
      createdAt: new Date().toISOString(),
    }

    companies.push(data)

    return HttpResponse.json({ data }, { status: 201 })
  }),

  http.put('*/api/companies/:id', async ({ params, request }) => {
    const index = companies.findIndex((company) => String(company.companyId) === params.id)

    if (index === -1) {
      return HttpResponse.json({ error: 'Company not found.' }, { status: 404 })
    }

    const body = (await request.json()) as CompanyBody
    const details = validateBody(body)

    if (details.length) {
      return HttpResponse.json({ error: 'Validation failed.', details }, { status: 400 })
    }

    const company = companies[index]

    if (duplicateName(body.companyName, company.companyId)) {
      return HttpResponse.json(
        { error: 'A company with this name already exists.' },
        { status: 409 },
      )
    }

    const data: Company = {
      ...company,
      ...companyFields(body),
    }

    companies[index] = data

    return HttpResponse.json({ data })
  }),
]

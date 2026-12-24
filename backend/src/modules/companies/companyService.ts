import { parseId, parseInput } from '../../common/schemas'
import { HttpError } from '../../errors/HttpError'
import { withTransaction } from '../../db/transaction'
import { readPdfText } from '../../utils/pdfText'
import { deleteStoredFile, requirePdf, savePdf } from '../../utils/upload'
import {
  companyBodySchema,
  companyQuerySchema,
  hiringRequestBodySchema,
  hiringRequestQuerySchema,
  hiringRequestStatusSchema,
} from './companySchema'
import type { HiringRequestStatus, HiringStatus } from './companySchema'
import * as companyRepository from './companyRepository'

const jdWarning =
  "We couldn't read the text in this JD. Upload a PDF made from Word or Google Docs."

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

// Remove a JD that could not be linked to a hiring request.
async function removeJd(path: string) {
  if (!/^jds\/[^/\\]+\.pdf$/i.test(path)) return

  await deleteStoredFile(path).catch(() => console.error('Could not remove an obsolete JD.'))
}

// Only expose the public hiring request information.
function toPublicHiringRequest(request: companyRepository.HiringRequestDetail) {
  const { jdFilePath, jdText, ...data } = request

  return {
    ...data,
    jdUrl: jdFilePath ? `/api/hiring-requests/${request.hiringRequestId}/jd` : null,
    jdText: jdFilePath ? null : jdText,
    warning: jdFilePath && !jdText?.trim() ? jdWarning : null,
  }
}

export async function getHiringRequests(query: unknown) {
  const filters = parseInput(hiringRequestQuerySchema, query)

  return companyRepository.findHiringRequests(filters)
}

export async function getHiringRequest(rawId: unknown) {
  const id = parseId(rawId)

  const request = await companyRepository.findHiringRequestById(id)

  if (!request) {
    throw new HttpError(404, 'Hiring request not found.')
  }

  return toPublicHiringRequest(request)
}

export async function createHiringRequest(
  input: unknown,
  createdBy: number,
  file?: Express.Multer.File,
) {
  if (file && input && typeof input === 'object' && Object.hasOwn(input, 'jdText')) {
    throw new HttpError(400, 'Validation failed.', [
      { field: 'jd', message: 'Upload the JD as a PDF or paste its text, not both.' },
    ])
  }

  const body = parseInput(hiringRequestBodySchema, input)

  if (!file && body.jdText === undefined) {
    throw new HttpError(400, 'Validation failed.', [
      { field: 'jd', message: 'Upload the JD as a PDF or paste its text.' },
    ])
  }

  const pdf = file ? requirePdf(file) : null

  const company = await companyRepository.findCompanyById(body.companyId)

  if (!company) {
    throw new HttpError(404, 'Company not found.')
  }

  const text = pdf ? await readPdfText(pdf.buffer) : body.jdText!
  const path = pdf ? await savePdf(pdf, 'jds') : null

  let request: companyRepository.HiringRequest

  try {
    request = await companyRepository.createHiringRequest(body, path, text, createdBy)
  } catch (error) {
    if (path) await removeJd(path)
    throw error
  }

  return toPublicHiringRequest({
    ...request,
    companyName: company.companyName,
    sentCount: 0,
    acceptedCount: 0,
  })
}

// Cancellation is allowed before sending; closing is allowed after sending.
export function canChangeHiringStatus(
  currentStatus: HiringStatus,
  nextStatus: HiringRequestStatus['status'],
): boolean {
  if (nextStatus === 'Cancelled') {
    return currentStatus === 'Open' || currentStatus === 'Matching'
  }

  return nextStatus === 'Closed' && currentStatus === 'Sent'
}

export async function updateHiringRequestStatus(rawId: unknown, input: unknown) {
  const id = parseId(rawId)
  const body = parseInput(hiringRequestStatusSchema, input)

  await withTransaction(async (client) => {
    const currentStatus = await companyRepository.lockHiringRequestStatus(id, client)
    if (!currentStatus) {
      throw new HttpError(404, 'Hiring request not found.')
    }

    if (!canChangeHiringStatus(currentStatus, body.status)) {
      throw new HttpError(
        409,
        `Cannot change hiring request status from ${currentStatus} to ${body.status}.`,
      )
    }

    if (
      body.status === 'Closed' &&
      (await companyRepository.hasUnansweredSentMatches(id, client))
    ) {
      throw new HttpError(409, "Record the company's answer for every sent trainee before closing.")
    }

    const updated = await companyRepository.updateHiringRequestStatus(
      id,
      body.status,
      currentStatus,
      client,
    )
    if (!updated) {
      throw new HttpError(409, 'The hiring request status has changed. Refresh and try again.')
    }
  })

  return getHiringRequest(rawId)
}

export async function getHiringRequestJd(rawId: unknown) {
  const id = parseId(rawId)

  const request = await companyRepository.findHiringRequestById(id)

  if (!request) {
    throw new HttpError(404, 'Hiring request not found.')
  }

  if (request.jdFilePath === null) {
    throw new HttpError(404, 'This request has a pasted JD, not a file.')
  }

  if (!/^jds\/[^/\\]+\.pdf$/i.test(request.jdFilePath)) {
    throw new HttpError(404, 'JD file not found.')
  }

  return request.jdFilePath
}

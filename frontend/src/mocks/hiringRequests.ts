import { http, HttpResponse } from 'msw'
import type {
  HiringRequestDetail,
  HiringRequestListItem,
  HiringRequestStatusBody,
  HiringStatus,
  SentMatch,
  MatchAnswerBody,
} from '../pages/companies/types'
import { signedInUser } from './auth'

const companies = [
  { companyId: 1, companyName: 'Cedar Code Studio' },
  { companyId: 2, companyName: 'Phoenician Pay' },
  { companyId: 3, companyName: 'Tyre Tech Labs' },
  { companyId: 4, companyName: 'Bekaa AgriTech' },
]

const statuses: HiringStatus[] = ['Open', 'Matching', 'Sent', 'Closed', 'Cancelled']

const seedRequests: HiringRequestDetail[] = [
  {
    hiringRequestId: 1,
    companyId: 1,
    companyName: 'Cedar Code Studio',
    roleTitle: 'Frontend developer',
    developersNeeded: 2,
    deadline: '2026-12-30',
    status: 'Closed',
    createdBy: 9,
    createdAt: '2026-11-05T09:00:00',
    sentCount: 3,
    acceptedCount: 2,
    jdUrl: '/api/hiring-requests/1/jd',
    warning: null,
  },
  {
    hiringRequestId: 2,
    companyId: 2,
    companyName: 'Phoenician Pay',
    roleTitle: 'Backend developer',
    developersNeeded: 2,
    deadline: '2026-12-31',
    status: 'Open',
    createdBy: 9,
    createdAt: '2026-11-06T09:00:00',
    sentCount: 0,
    acceptedCount: 0,
    jdUrl: '/api/hiring-requests/2/jd',
    warning: null,
  },
  {
    hiringRequestId: 3,
    companyId: 3,
    companyName: 'Tyre Tech Labs',
    roleTitle: 'Junior React developer',
    developersNeeded: 3,
    deadline: '2027-01-15',
    status: 'Sent',
    createdBy: 9,
    createdAt: '2026-12-01T09:00:00',
    sentCount: 4,
    acceptedCount: 1,
    jdUrl: '/api/hiring-requests/3/jd',
    warning: null,
  },
  {
    hiringRequestId: 4,
    companyId: 2,
    companyName: 'Phoenician Pay',
    roleTitle: 'Full stack developer',
    developersNeeded: 2,
    deadline: '2027-01-20',
    status: 'Matching',
    createdBy: 9,
    createdAt: '2026-12-08T09:00:00',
    sentCount: 0,
    acceptedCount: 0,
    jdUrl: '/api/hiring-requests/4/jd',
    warning: null,
  },
  {
    hiringRequestId: 5,
    companyId: 1,
    companyName: 'Cedar Code Studio',
    roleTitle: 'Frontend intern',
    developersNeeded: 1,
    deadline: null,
    status: 'Cancelled',
    createdBy: 9,
    createdAt: '2026-12-12T09:00:00',
    sentCount: 0,
    acceptedCount: 0,
    jdUrl: '/api/hiring-requests/5/jd',
    warning: null,
  },
]

// A small sample job description PDF for mock previews.
const samplePdf =
  'JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA2MTIgNzkyXSAvUmVzb3VyY2VzIDw8IC9Gb250IDw8IC9GMSA0IDAgUiA+PiA+PiAvQ29udGVudHMgNSAwIFIgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhID4+CmVuZG9iago1IDAgb2JqCjw8IC9MZW5ndGggMTIyID4+CnN0cmVhbQpCVCAvRjEgMTggVGYgNDggNzIwIFRkIChTYW1wbGUgam9iIGRlc2NyaXB0aW9uKSBUaiAwIC0zMCBUZCAvRjEgMTIgVGYgKFNraWxsczogUmVhY3QsIE5vZGUuanMsIEV4cHJlc3MsIFBvc3RncmVTUUwpIFRqIEVUCmVuZHN0cmVhbQplbmRvYmoKeHJlZgowIDYKMDAwMDAwMDAwMCA2NTUzNSBmIAowMDAwMDAwMDA5IDAwMDAwIG4gCjAwMDAwMDAwNTggMDAwMDAgbiAKMDAwMDAwMDExNSAwMDAwMCBuIAowMDAwMDAwMjQxIDAwMDAwIG4gCjAwMDAwMDAzMTEgMDAwMDAgbiAKdHJhaWxlcgo8PCAvU2l6ZSA2IC9Sb290IDEgMCBSID4+CnN0YXJ0eHJlZgo0ODMKJSVFT0YK'

let hiringRequests = seedRequests.map((request) => ({ ...request }))

const uploadedPdfs = new Map<number, Blob>()

function seedSentMatches(): SentMatch[] {
  return seedRequests.flatMap((request) =>
    Array.from({ length: request.sentCount }, (_, index) => {
      const matchId = request.hiringRequestId * 100 + index + 1
      const status: SentMatch['status'] =
        index < request.acceptedCount
          ? 'Accepted'
          : request.status === 'Closed'
            ? 'NotAccepted'
            : 'Sent'
      return {
        matchId,
        hiringRequestId: request.hiringRequestId,
        traineeId: matchId,
        traineeName: 'Trainee ' + (index + 1),
        status,
        sentAt: request.createdAt,
        answeredAt: status === 'Sent' ? null : request.createdAt,
        placementId: status === 'Accepted' ? matchId : null,
        startDate: status === 'Accepted' ? '2026-12-01' : null,
      }
    }),
  )
}

let sentMatches = seedSentMatches()

function answerAccessError() {
  const user = signedInUser()
  if (!user) return HttpResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (user.role !== 'Director' && user.role !== 'EmploymentOfficer') {
    return HttpResponse.json({ error: "You don't have access to this." }, { status: 403 })
  }
  return null
}

// Restore requests and uploaded files before another test.
export function resetHiringRequestMocks() {
  hiringRequests = seedRequests.map((request) => ({ ...request }))
  uploadedPdfs.clear()
  sentMatches = seedSentMatches()
}

function toListItem(request: HiringRequestDetail): HiringRequestListItem {
  const { jdUrl: _jdUrl, jdText: _jdText, warning: _warning, ...item } = request

  return item
}

function findRequest(id: string) {
  return hiringRequests.find((request) => String(request.hiringRequestId) === id)
}

function notFound() {
  return HttpResponse.json({ error: 'Hiring request not found.' }, { status: 404 })
}

function isPositiveInteger(value: string): boolean {
  const number = Number(value)

  return /^\d+$/.test(value) && Number.isInteger(number) && number >= 1 && number <= 2147483647
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const date = new Date(`${value}T00:00:00Z`)

  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function canChangeStatus(current: HiringStatus, next: HiringRequestStatusBody['status']): boolean {
  if (next === 'Cancelled') {
    return current === 'Open' || current === 'Matching'
  }

  return current === 'Sent'
}

export const hiringRequestHandlers = [
  http.get('*/api/hiring-requests/:id/sent-matches', ({ params }) => {
    const refused = answerAccessError()
    if (refused) return refused
    const item = findRequest(String(params.id))
    if (!item) return notFound()
    return HttpResponse.json({
      data: sentMatches.filter((match) => match.hiringRequestId === item.hiringRequestId),
    })
  }),
  http.patch('*/api/matches/:id/answer', async ({ params, request }) => {
    const refused = answerAccessError()
    if (refused) return refused
    const match = sentMatches.find((row) => row.matchId === Number(params.id))
    if (!match) return HttpResponse.json({ error: 'Match not found.' }, { status: 404 })
    const body = (await request.json()) as MatchAnswerBody
    if (body.answer !== 'Accepted' && body.answer !== 'NotAccepted')
      return HttpResponse.json({ error: 'Validation failed.' }, { status: 400 })
    if (body.answer === 'Accepted' && (!body.startDate || !isValidDate(body.startDate))) {
      return HttpResponse.json(
        {
          error: 'Validation failed.',
          details: [{ field: 'startDate', message: 'Enter the start date.' }],
        },
        { status: 400 },
      )
    }
    if (match.status !== 'Sent')
      return HttpResponse.json({ error: 'This trainee was already answered.' }, { status: 409 })
    if (
      body.answer === 'Accepted' &&
      sentMatches.some((row) => row.traineeId === match.traineeId && row.status === 'Accepted')
    ) {
      return HttpResponse.json(
        { error: 'This trainee already has an active placement.' },
        { status: 409 },
      )
    }
    const item = findRequest(String(match.hiringRequestId))
    if (!item) return notFound()
    match.status = body.answer
    match.answeredAt = new Date().toISOString()
    if (body.answer === 'Accepted') {
      match.startDate = body.startDate
      match.placementId = match.matchId
    }
    const rows = sentMatches.filter((row) => row.hiringRequestId === item.hiringRequestId)
    item.acceptedCount = rows.filter((row) => row.status === 'Accepted').length
    if (item.status === 'Sent' && rows.every((row) => row.status !== 'Sent')) item.status = 'Closed'
    return HttpResponse.json({ data: match })
  }),
  http.get('*/api/hiring-requests', ({ request }) => {
    const url = new URL(request.url)
    const status = url.searchParams.get('status')
    const companyId = url.searchParams.get('companyId')

    if (status !== null && !statuses.includes(status as HiringStatus)) {
      return HttpResponse.json({ error: 'Invalid hiring request status.' }, { status: 400 })
    }

    if (companyId !== null && !isPositiveInteger(companyId)) {
      return HttpResponse.json({ error: 'Invalid company ID.' }, { status: 400 })
    }

    const data = hiringRequests
      .filter(
        (item) =>
          (!status || item.status === status) &&
          (!companyId || item.companyId === Number(companyId)),
      )
      .sort(
        (first, second) =>
          second.createdAt.localeCompare(first.createdAt) ||
          second.hiringRequestId - first.hiringRequestId,
      )
      .map(toListItem)

    return HttpResponse.json({ data })
  }),

  http.get('*/api/hiring-requests/:id', ({ params }) => {
    const data = findRequest(String(params.id))

    if (!data) {
      return notFound()
    }

    return HttpResponse.json({ data })
  }),

  http.post('*/api/hiring-requests', async ({ request }) => {
    const form = await request.formData()

    const companyId = String(form.get('companyId') ?? '')
    const roleTitle = String(form.get('roleTitle') ?? '').trim()
    const developersNeeded = String(form.get('developersNeeded') ?? '')
    const deadline = form.get('deadline')
    const jd = form.get('jd')
    const textValue = form.get('jdText')
    const jdText = typeof textValue === 'string' ? textValue.trim() : null

    const details: { field: string; message: string }[] = []

    if (!isPositiveInteger(companyId)) {
      details.push({
        field: 'companyId',
        message: 'Choose a company.',
      })
    }

    if (!roleTitle || roleTitle.length > 150) {
      details.push({
        field: 'roleTitle',
        message: 'Enter a role title with no more than 150 characters.',
      })
    }

    if (!isPositiveInteger(developersNeeded)) {
      details.push({
        field: 'developersNeeded',
        message: 'Enter a valid number of trainees.',
      })
    }

    if (deadline !== null && (typeof deadline !== 'string' || !isValidDate(deadline))) {
      details.push({
        field: 'deadline',
        message: 'Enter a valid deadline.',
      })
    }

    if (details.length > 0) {
      return HttpResponse.json({ error: 'Validation failed.', details }, { status: 400 })
    }

    const company = companies.find((item) => item.companyId === Number(companyId))

    if (!company) {
      return HttpResponse.json({ error: 'Company not found.' }, { status: 404 })
    }

    if ((jd !== null) === (textValue !== null)) {
      const message = jd
        ? 'Upload the JD as a PDF or paste its text, not both.'
        : 'Upload the JD as a PDF or paste its text.'
      return HttpResponse.json(
        { error: 'Validation failed.', details: [{ field: 'jd', message }] },
        { status: 400 },
      )
    }
    if (textValue !== null && (!jdText || jdText.length < 50 || jdText.length > 20000)) {
      const message =
        !jdText || jdText.length < 50
          ? 'Enter at least 50 characters for the job description.'
          : 'Job description cannot be longer than 20,000 characters.'
      return HttpResponse.json(
        { error: 'Validation failed.', details: [{ field: 'jdText', message }] },
        { status: 400 },
      )
    }
    if (jd !== null && (typeof jd === 'string' || jd.type !== 'application/pdf')) {
      return HttpResponse.json({ error: 'Upload a PDF file.' }, { status: 400 })
    }

    if (jd && jd.size > 5 * 1024 * 1024) {
      return HttpResponse.json({ error: 'The file is bigger than 5 MB.' }, { status: 413 })
    }

    const hiringRequestId = Math.max(0, ...hiringRequests.map((item) => item.hiringRequestId)) + 1

    // Simulate an unreadable PDF without running a PDF parser.
    const warning =
      jd?.name === 'no-text.pdf' ? "We couldn't read the text in this job description." : null

    const data: HiringRequestDetail = {
      hiringRequestId,
      companyId: company.companyId,
      companyName: company.companyName,
      roleTitle,
      developersNeeded: Number(developersNeeded),
      deadline: typeof deadline === 'string' ? deadline : null,
      status: 'Open',
      createdBy: 9,
      createdAt: new Date().toISOString(),
      sentCount: 0,
      acceptedCount: 0,
      jdUrl: jd ? `/api/hiring-requests/${hiringRequestId}/jd` : null,
      jdText: jd ? null : jdText,
      warning,
    }

    hiringRequests.push(data)
    if (jd) uploadedPdfs.set(hiringRequestId, jd)

    return HttpResponse.json({ data }, { status: 201 })
  }),

  http.patch('*/api/hiring-requests/:id/status', async ({ params, request }) => {
    const item = findRequest(String(params.id))

    if (!item) {
      return notFound()
    }

    const body = (await request.json()) as HiringRequestStatusBody

    if (body.status !== 'Cancelled' && body.status !== 'Closed') {
      return HttpResponse.json({ error: 'Choose Cancelled or Closed.' }, { status: 400 })
    }

    if (!canChangeStatus(item.status, body.status)) {
      return HttpResponse.json({ error: 'This status change is not allowed.' }, { status: 409 })
    }

    if (
      body.status === 'Closed' &&
      sentMatches.some(
        (match) => match.hiringRequestId === item.hiringRequestId && match.status === 'Sent',
      )
    ) {
      return HttpResponse.json(
        { error: "Record the company's answer for every sent trainee before closing." },
        { status: 409 },
      )
    }

    item.status = body.status

    return HttpResponse.json({ data: item })
  }),

  http.get('*/api/hiring-requests/:id/jd', async ({ params }) => {
    const item = findRequest(String(params.id))

    if (!item) {
      return notFound()
    }

    if (!item.jdUrl)
      return HttpResponse.json(
        { error: 'This request has a pasted JD, not a file.' },
        { status: 404 },
      )

    const uploaded = uploadedPdfs.get(item.hiringRequestId)

    const bytes = uploaded
      ? await uploaded.arrayBuffer()
      : Uint8Array.from(atob(samplePdf), (character) => character.charCodeAt(0)).buffer

    return HttpResponse.arrayBuffer(bytes, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="hiring-request-${item.hiringRequestId}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    })
  }),
]

// Fake answers for the top bar search (SCRUM-96), with the same role rules as the API.
// Owner: Mohammad. Mohammad Dawi (4) teaches cohorts 3 and 4 and is not a lead.

import { delay, http, HttpResponse } from 'msw'
import type { SearchResults } from '../app/searchTypes'
import { signedInUser } from './auth'

const TRAINEES = [
  { traineeId: 24, fullName: 'Bilal Odeh', cohortNumber: 4, trackName: 'Full stack' },
  { traineeId: 12, fullName: 'Jeneen Abou Laila', cohortNumber: 4, trackName: 'Full stack' },
  { traineeId: 30, fullName: 'Fadi Issa', cohortNumber: 3, trackName: 'Full stack' },
  { traineeId: 44, fullName: 'Ziad Hamoud', cohortNumber: 1, trackName: 'Full stack' },
]

const COHORTS = [1, 2, 3, 4, 5].map((n) => ({
  cohortId: n,
  cohortNumber: n,
  trackName: 'Full stack',
  status: n < 4 ? 'Closed' : n === 4 ? 'InTraining' : 'Upcoming',
}))

const COMPANIES = [
  { companyId: 3, companyName: 'Phoenician Pay', field: 'Fintech' },
  { companyId: 2, companyName: 'Tyre Tech Labs', field: 'Health tech' },
]

const REQUESTS = [
  {
    requestId: 2,
    roleTitle: 'Junior backend developer',
    companyName: 'Phoenician Pay',
    status: 'Closed',
  },
  {
    requestId: 4,
    roleTitle: 'Junior React developer',
    companyName: 'Tyre Tech Labs',
    status: 'Sent',
  },
]

const TRAINER_COHORTS = [3, 4]

let failNext = false

// Tests call this to see the error line
export function failNextSearch(): void {
  failNext = true
}

function has(text: string, ...values: (string | null)[]) {
  return values.some((value) => value?.toLowerCase().includes(text.toLowerCase()))
}

export const searchHandlers = [
  http.get('*/api/search', async ({ request }) => {
    await delay(20)
    const user = signedInUser()
    if (!user) {
      return HttpResponse.json({ error: 'Authentication required.' }, { status: 401 })
    }
    if (user.role === 'Trainee') {
      return HttpResponse.json({ error: "You don't have access to this." }, { status: 403 })
    }
    if (failNext) {
      failNext = false
      return HttpResponse.json({ error: 'Something went wrong.' }, { status: 500 })
    }

    const q = (new URL(request.url).searchParams.get('q') ?? '').trim()
    const number = /^(?:cohort\s*)?(\d+)$/i.exec(q)?.[1]
    const trainer = user.role === 'Trainer'
    const people = user.role !== 'EmploymentOfficer'

    const results: SearchResults = {
      trainees: people
        ? TRAINEES.filter((t) => has(q, t.fullName))
            .filter((t) => !trainer || TRAINER_COHORTS.includes(t.cohortNumber))
            .slice(0, 5)
        : [],
      cohorts: people
        ? COHORTS.filter((c) => String(c.cohortNumber) === number || has(q, c.trackName))
            .filter((c) => !trainer || TRAINER_COHORTS.includes(c.cohortId))
            .slice(0, 5)
        : [],
      companies:
        user.role === 'Trainer' ? [] : COMPANIES.filter((c) => has(q, c.companyName, c.field)),
      hiringRequests:
        user.role === 'Admin' || (trainer && !user.isLead)
          ? []
          : REQUESTS.filter((r) => has(q, r.roleTitle, r.companyName)),
    }
    return HttpResponse.json({ data: results })
  }),
]

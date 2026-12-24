import { http, HttpResponse } from 'msw'
import type {
  MatchedTrainee,
  NotMatchedTrainee,
  PlacementOutcome,
  PlacementOutcomeBody,
  PlacementOverview,
  PlacementTrainee,
  WorkingTrainee,
} from '../pages/placements/types'
import { signedInUser } from './auth'
import { getMockCompanyPlacements } from './companies'
import { excelFile } from './excelFile'

function trainee(traineeId: number, traineeName: string, cohortNumber: number): PlacementTrainee {
  return {
    traineeId,
    traineeName,
    cohortId: cohortNumber,
    cohortNumber,
    trackId: 1,
    trackName: 'Full stack',
  }
}
const notMatched: NotMatchedTrainee[] = [
  {
    ...trainee(10, 'Mohammad Kassem', 4),
    enrollmentStatus: 'InTraining',
  },
  {
    ...trainee(11, 'Abdalaziz Hweidi', 4),
    enrollmentStatus: 'InTraining',
  },
  {
    ...trainee(12, 'Jeneen Abou Laila', 4),
    enrollmentStatus: 'InTraining',
  },
  {
    ...trainee(13, 'Lina Haddad', 4),
    enrollmentStatus: 'InTraining',
  },
  {
    ...trainee(14, 'Omar Saleh', 4),
    enrollmentStatus: 'InTraining',
  },
  {
    ...trainee(15, 'Rania Khalil', 4),
    enrollmentStatus: 'InTraining',
  },
  {
    ...trainee(32, 'Mahmoud Shibli', 3),
    enrollmentStatus: 'Graduated',
  },
  {
    ...trainee(38, 'Lama Habib', 2),
    enrollmentStatus: 'Graduated',
  },
]

const matched: MatchedTrainee[] = [
  {
    ...trainee(31, 'Rasha Hijazi', 3),
    matchId: 11,
    hiringRequestId: 4,
    companyId: 2,
    companyName: 'Tyre Tech Labs',
    roleTitle: 'Junior React developer',
    sentAt: '2026-12-12 10:00:00',
  },
  {
    ...trainee(35, 'Aya Mustafa', 3),
    matchId: 12,
    hiringRequestId: 4,
    companyId: 2,
    companyName: 'Tyre Tech Labs',
    roleTitle: 'Junior React developer',
    sentAt: '2026-12-12 10:00:00',
  },
]

const seedWorking: WorkingTrainee[] = [
  {
    ...trainee(37, 'Karim Aoun', 2),
    placementId: 3,
    matchId: 4,
    hiringRequestId: 2,
    companyId: 3,
    companyName: 'Phoenician Pay',
    roleTitle: 'Junior backend developer',
    startDate: '2026-06-15',
    endDate: '2026-12-11',
    outcome: 'Kept',
  },
  {
    ...trainee(30, 'Fadi Issa', 3),
    placementId: 5,
    matchId: 8,
    hiringRequestId: 3,
    companyId: 6,
    companyName: 'Olive Cloud',
    roleTitle: 'Junior backend and DevOps developer',
    startDate: '2026-10-19',
    endDate: null,
    outcome: 'InInternship',
  },
]

let working = structuredClone(seedWorking)

export function resetPlacementMocks() {
  working = structuredClone(seedWorking)
}

const outcomes: PlacementOutcome[] = ['InInternship', 'Kept', 'NotKept', 'Left']

function accessError() {
  const user = signedInUser()

  if (!user) {
    return HttpResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }

  if (user.role !== 'Director' && user.role !== 'EmploymentOfficer') {
    return HttpResponse.json({ error: "You don't have access to this." }, { status: 403 })
  }

  return null
}

function group<T>(items: T[]) {
  return {
    count: items.length,
    items,
  }
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const date = new Date(`${value}T00:00:00Z`)

  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export const placementHandlers = [
  http.get('*/api/placements/overview', ({ request }) => {
    const refused = accessError()

    if (refused) return refused

    const params = new URL(request.url).searchParams
    const cohortId = params.get('cohortId')
    const trackId = params.get('trackId')

    function visible(item: PlacementTrainee) {
      return (
        (!cohortId || item.cohortId === Number(cohortId)) &&
        (!trackId || item.trackId === Number(trackId))
      )
    }

    const data: PlacementOverview = {
      notMatched: group(notMatched.filter(visible)),
      matched: group(matched.filter(visible)),
      working: group(
        working.filter(
          (item) => visible(item) && (item.outcome === 'InInternship' || item.outcome === 'Kept'),
        ),
      ),
    }

    return HttpResponse.json({ data })
  }),

  // SCRUM-38: the same board as an Excel file, named after its filters
  http.get('*/api/placements/overview/export', ({ request }) => {
    const refused = accessError()

    if (refused) return refused

    const params = new URL(request.url).searchParams
    const parts = ['Placements']
    if (params.get('cohortId')) parts.push(`Cohort-${params.get('cohortId')}`)
    if (params.get('trackId')) parts.push(`Track-${params.get('trackId')}`)
    parts.push('2026-12-23')

    return excelFile(`${parts.join('-')}.xlsx`)
  }),

  http.put('*/api/placements/:id', async ({ params, request }) => {
    const refused = accessError()

    if (refused) return refused

    // The company profile has its own existing mock history fixtures.
    const allPlacements = [...working, ...getMockCompanyPlacements()]
    const placement = allPlacements.find((item) => item.placementId === Number(params.id))

    if (!placement) {
      return HttpResponse.json({ error: 'Placement not found.' }, { status: 404 })
    }

    const body = (await request.json()) as PlacementOutcomeBody

    if (!outcomes.includes(body.outcome)) {
      return HttpResponse.json({ error: 'Invalid placement outcome.' }, { status: 400 })
    }

    const endDate = body.endDate ?? null
    let dateError = ''

    if ((body.outcome === 'Left' || body.outcome === 'NotKept') && endDate === null) {
      dateError = 'An end date is required for this outcome.'
    } else if (endDate !== null) {
      if (!isValidDate(endDate)) {
        dateError = 'Enter a valid end date.'
      } else if (endDate < placement.startDate) {
        dateError = 'The end date must be on or after the start date.'
      }
    }

    if (dateError) {
      return HttpResponse.json(
        {
          error: 'Validation failed.',
          details: [
            {
              field: 'endDate',
              message: dateError,
            },
          ],
        },
        { status: 400 },
      )
    }

    const active = body.outcome === 'InInternship' || body.outcome === 'Kept'

    if (
      active &&
      allPlacements.some(
        (item) =>
          item.traineeId === placement.traineeId &&
          item.placementId !== placement.placementId &&
          ['InInternship', 'Kept'].includes(item.outcome),
      )
    ) {
      return HttpResponse.json(
        {
          error: 'This trainee already has an active placement.',
        },
        { status: 409 },
      )
    }

    placement.outcome = body.outcome
    placement.endDate = endDate

    return HttpResponse.json({
      data: {
        placementId: placement.placementId,
        matchId: 'matchId' in placement ? placement.matchId : placement.placementId,
        startDate: placement.startDate,
        endDate: placement.endDate,
        outcome: placement.outcome,
        updatedAt: new Date().toISOString(),
      },
    })
  }),
]

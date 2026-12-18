// Fake answers for the cohorts module, the same cohorts as the seed. Owner: Mohammad.
// Copy this file for your module (ex: mocks/companies.ts) and add it in mocks/handlers.ts.

import { http, HttpResponse } from 'msw'
import type {
  Cohort,
  CohortDetail,
  CohortStaffMember,
  CohortTrainee,
  StaffPosition,
} from '../pages/cohorts/cohortTypes'
import { signedInUser } from './auth'

export const tracks = [
  { trackId: 1, trackName: 'Full stack' },
  { trackId: 2, trackName: 'Mobile development' },
  { trackId: 3, trackName: 'English' },
  { trackId: 4, trackName: 'Life skills' },
]

// The trainers the mock knows, with their seed ids
const people: Record<number, string> = {
  3: 'Rim Al Mahmoud',
  4: 'Mohammad Dawi',
  5: 'Yehya Kassem',
  7: 'Shaghig Parseghian',
}

let nextStaffId = 100

function staff(userId: number, trackId: number, position: StaffPosition): CohortStaffMember {
  nextStaffId += 1
  return {
    cohortStaffId: nextStaffId,
    userId,
    fullName: people[userId],
    trackId,
    trackName: tracks[trackId - 1].trackName,
    position,
  }
}

function trainee(userId: number, fullName: string, attendanceRate: number): CohortTrainee {
  return {
    enrollmentId: userId,
    userId,
    fullName,
    email: `${fullName.toLowerCase().replace(' ', '.')}@digitalhub.test`,
    status: 'InTraining',
    joinedAt: '2026-10-15',
    attendanceRate,
  }
}

type StoredCohort = Omit<
  CohortDetail,
  'traineeCount' | 'leadTrainer' | 'averageAttendance' | 'tracks'
> & { averageAttendance: number | null }

function seed(): StoredCohort[] {
  return [
    {
      cohortId: 5,
      cohortNumber: 5,
      startDate: '2027-03-15',
      endDate: '2027-07-16',
      status: 'Upcoming',
      averageAttendance: null,
      staff: [staff(3, 1, 'Lead')],
      trainees: [],
    },
    {
      cohortId: 4,
      cohortNumber: 4,
      startDate: '2026-10-15',
      endDate: '2027-02-12',
      status: 'InTraining',
      averageAttendance: 89,
      staff: [staff(3, 1, 'Lead'), staff(4, 1, 'Instructor'), staff(5, 2, 'Instructor')],
      trainees: [
        trainee(10, 'Mohammad Kassem', 95),
        trainee(12, 'Jeneen Abou Laila', 91),
        trainee(16, 'Bilal Odeh', 40),
      ],
    },
    {
      cohortId: 1,
      cohortNumber: 1,
      startDate: '2025-09-01',
      endDate: '2025-12-31',
      status: 'Closed',
      averageAttendance: 85,
      staff: [staff(3, 1, 'Lead'), staff(7, 3, 'Lead')],
      trainees: [],
    },
  ]
}

let cohorts = seed()

// Tests call this so every test starts from the same cohorts
export function resetMockCohorts(): void {
  nextStaffId = 100
  cohorts = seed()
}

// The numbers the real API works out in SQL
function withCounts(cohort: StoredCohort): CohortDetail {
  const lead = [...cohort.staff]
    .sort((a, b) => a.trackId - b.trackId)
    .find((member) => member.position === 'Lead')
  const trackIds = new Set(cohort.staff.map((member) => member.trackId))

  return {
    ...cohort,
    traineeCount: cohort.trainees.filter((item) => item.status !== 'Dropped').length,
    leadTrainer: lead?.fullName ?? null,
    tracks: tracks.filter((track) => trackIds.has(track.trackId)).map((track) => track.trackName),
  }
}

function summary(cohort: StoredCohort): Cohort {
  const { staff: _staff, trainees: _trainees, ...rest } = withCounts(cohort)
  return rest
}

// Like requireCohortStaff: a trainer only reaches the cohorts they teach in
function visible(cohort: StoredCohort): boolean {
  const user = signedInUser()
  return user?.role !== 'Trainer' || cohort.staff.some((member) => member.userId === user.userId)
}

const notFound = () => HttpResponse.json({ error: 'Cohort not found.' }, { status: 404 })

function findCohort(id: unknown): StoredCohort | undefined {
  return cohorts.find((cohort) => cohort.cohortId === Number(id))
}

type CohortBody = Pick<Cohort, 'cohortNumber' | 'startDate' | 'endDate' | 'status'>

// The two rules the real API checks first: the end date, then a free number
function checkCohort(body: CohortBody, cohortId?: number) {
  if (!(body.endDate > body.startDate)) {
    return HttpResponse.json(
      {
        error: 'Validation failed.',
        details: [{ field: 'endDate', message: 'The end date must be after the start date.' }],
      },
      { status: 400 },
    )
  }

  if (cohorts.some((c) => c.cohortNumber === body.cohortNumber && c.cohortId !== cohortId)) {
    return HttpResponse.json(
      { error: 'A cohort with this number already exists.' },
      { status: 409 },
    )
  }

  return null
}

export const cohortHandlers = [
  // Same shape as the real GET /api/tracks: { data: Track[] }
  http.get('*/api/tracks', ({ request }) => {
    const search = new URL(request.url).searchParams.get('search')?.toLowerCase() ?? ''
    return HttpResponse.json({
      data: tracks.filter((track) => track.trackName.toLowerCase().includes(search)),
    })
  }),

  http.get('*/api/tracks/:id', ({ params }) => {
    const track = tracks.find((item) => item.trackId === Number(params.id))
    return track
      ? HttpResponse.json({ data: track })
      : HttpResponse.json({ error: 'Track not found.' }, { status: 404 })
  }),

  http.get('*/api/cohorts', ({ request }) => {
    const status = new URL(request.url).searchParams.get('status')
    const list = cohorts
      .filter(visible)
      .filter((cohort) => !status || cohort.status === status)
      .sort((a, b) => b.cohortNumber - a.cohortNumber)
    return HttpResponse.json({ data: list.map(summary) })
  }),

  http.get('*/api/cohorts/:id', ({ params }) => {
    const cohort = findCohort(params.id)
    return cohort && visible(cohort) ? HttpResponse.json({ data: withCounts(cohort) }) : notFound()
  }),

  http.post('*/api/cohorts', async ({ request }) => {
    const body = (await request.json()) as CohortBody
    const refused = checkCohort(body)
    if (refused) {
      return refused
    }

    const cohort: StoredCohort = {
      ...body,
      cohortId: Math.max(...cohorts.map((item) => item.cohortId)) + 1,
      averageAttendance: null,
      staff: [],
      trainees: [],
    }
    cohorts.push(cohort)
    return HttpResponse.json({ data: withCounts(cohort) }, { status: 201 })
  }),

  http.put('*/api/cohorts/:id', async ({ params, request }) => {
    const cohort = findCohort(params.id)
    if (!cohort) {
      return notFound()
    }

    const body = (await request.json()) as CohortBody
    const refused = checkCohort(body, cohort.cohortId)
    if (refused) {
      return refused
    }

    Object.assign(cohort, body)
    return HttpResponse.json({ data: withCounts(cohort) })
  }),

  http.post('*/api/cohorts/:id/staff', async ({ params, request }) => {
    const cohort = findCohort(params.id)
    if (!cohort) {
      return notFound()
    }

    const body = (await request.json()) as {
      userId: number
      trackId: number
      position: StaffPosition
    }
    const onTrack = cohort.staff.filter((member) => member.trackId === body.trackId)

    if (onTrack.some((member) => member.userId === body.userId)) {
      return HttpResponse.json(
        { error: 'This person is already assigned to this cohort and track.' },
        { status: 409 },
      )
    }

    if (body.position === 'Lead' && onTrack.some((member) => member.position === 'Lead')) {
      return HttpResponse.json(
        { error: 'This track already has a lead trainer in this cohort.' },
        { status: 409 },
      )
    }

    cohort.staff.push(staff(body.userId, body.trackId, body.position))
    return HttpResponse.json({ data: withCounts(cohort) }, { status: 201 })
  }),

  http.delete('*/api/cohorts/:id/staff/:cohortStaffId', ({ params }) => {
    const cohort = findCohort(params.id)
    const index =
      cohort?.staff.findIndex((member) => member.cohortStaffId === Number(params.cohortStaffId)) ??
      -1

    if (!cohort || index < 0) {
      return HttpResponse.json(
        { error: "This person is not on this cohort's staff." },
        { status: 404 },
      )
    }

    cohort.staff.splice(index, 1)
    return HttpResponse.json({ data: withCounts(cohort) })
  }),
]

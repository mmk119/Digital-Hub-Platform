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
import { isStaffEmail } from './staff'
import { mockMinRate } from './settings'

export const tracks = [
  { trackId: 1, trackName: 'Full stack', isCohortTrack: true },
  { trackId: 2, trackName: 'Mobile development', isCohortTrack: true },
  { trackId: 3, trackName: 'English', isCohortTrack: false },
  { trackId: 4, trackName: 'Life skills', isCohortTrack: false },
]

// The trainers the mock knows, with their seed ids
const people: Record<number, string> = {
  3: 'Rim Al Mahmoud',
  4: 'Mohammad Dawi',
  5: 'Yehya Kassem',
  7: 'Shaghig Parseghian',
}

let nextStaffId = 100
let nextUserId = 200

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
  'traineeCount' | 'leadTrainer' | 'averageAttendance' | 'trackName' | 'minRate'
> & { averageAttendance: number | null }

function seed(): StoredCohort[] {
  return [
    {
      cohortId: 5,
      cohortNumber: 5,
      trackId: 1,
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
      trackId: 1,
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
      trackId: 1,
      startDate: '2025-09-01',
      endDate: '2025-12-31',
      status: 'Closed',
      averageAttendance: 85,
      staff: [staff(3, 1, 'Lead'), staff(7, 3, 'Lead')],
      // Dropped out, so the same email can join a new cohort again
      trainees: [{ ...trainee(30, 'Rami Saad', 70), status: 'Dropped', joinedAt: '2025-09-01' }],
    },
  ]
}

let cohorts = seed()

// Tests call this so every test starts from the same cohorts
export function resetMockCohorts(): void {
  nextStaffId = 100
  nextUserId = 200
  cohorts = seed()
}

// A test can give a trainee another rate, ex: null for one with only excused days
export function setMockTraineeRate(cohortId: number, userId: number, rate: number | null): void {
  const cohort = cohorts.find((item) => item.cohortId === cohortId)!
  cohort.trainees = cohort.trainees.map((item) =>
    item.userId === userId ? { ...item, attendanceRate: rate } : item,
  )
}

// The numbers the real API works out in SQL
function withCounts(cohort: StoredCohort): CohortDetail {
  // Only the Lead on the cohort's own track is its lead trainer
  const lead = cohort.staff.find(
    (member) => member.trackId === cohort.trackId && member.position === 'Lead',
  )

  return {
    ...cohort,
    trackName: tracks[cohort.trackId - 1].trackName,
    traineeCount: cohort.trainees.filter((item) => item.status !== 'Dropped').length,
    leadTrainer: lead?.fullName ?? null,
    // The detail carries the center's minimum, like the API
    minRate: mockMinRate(),
  }
}

function summary(cohort: StoredCohort): Cohort {
  const { staff: _staff, trainees: _trainees, minRate: _minRate, ...rest } = withCounts(cohort)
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

function refuse(error: string, status: number) {
  return HttpResponse.json({ error }, { status })
}

interface NewTraineeBody {
  fullName: string
  email: string
  temporaryPassword: string
  cohortId: number
  joinedAt: string
}

// The rules POST /api/trainees checks, in the same order
function addTrainee(body: NewTraineeBody) {
  const email = body.email.trim().toLowerCase()

  if (body.temporaryPassword.length < 8) {
    return HttpResponse.json(
      {
        error: 'Validation failed.',
        details: [{ field: 'temporaryPassword', message: 'Use at least 8 characters.' }],
      },
      { status: 400 },
    )
  }

  const cohort = findCohort(body.cohortId)
  if (!cohort) {
    return notFound()
  }
  if (cohort.status === 'Closed') {
    return refuse('This cohort is closed. Choose an upcoming or running cohort.', 400)
  }
  if (body.joinedAt < cohort.startDate || body.joinedAt > cohort.endDate) {
    return refuse('The joining date must be between the cohort start and end dates.', 400)
  }
  if (isStaffEmail(email)) {
    return refuse('This email is already used.', 409)
  }

  const past = cohorts.flatMap((item) =>
    item.trainees.filter((row) => row.email === email).map((row) => ({ cohort: item, row })),
  )
  if (past.some(({ row }) => row.status === 'Enrolled' || row.status === 'InTraining')) {
    return refuse('This trainee is already in an active cohort.', 409)
  }
  if (past.length && !past.some(({ row }) => row.status === 'Dropped')) {
    return refuse('This email is already used.', 409)
  }
  if (past.some((item) => item.cohort === cohort)) {
    return refuse('This trainee was already in this cohort.', 409)
  }

  // A returning trainee keeps their account and name
  const old = past[0]?.row
  const userId = old?.userId ?? nextUserId++
  const fullName = old?.fullName ?? body.fullName.trim()
  cohort.trainees.push({
    enrollmentId: userId * 100 + cohort.cohortId,
    userId,
    fullName,
    email,
    status: 'Enrolled',
    joinedAt: body.joinedAt,
    attendanceRate: null,
  })

  return HttpResponse.json(
    {
      data: { userId, fullName, cohortId: cohort.cohortId, status: 'Enrolled', rejoined: !!old },
    },
    { status: 201 },
  )
}

type CohortBody = Pick<Cohort, 'cohortNumber' | 'trackId' | 'startDate' | 'endDate' | 'status'>

// The rules the real API checks: the end date, a cohort track, a free number, a locked track
function checkCohort(body: CohortBody, current?: StoredCohort) {
  if (!(body.endDate > body.startDate)) {
    return HttpResponse.json(
      {
        error: 'Validation failed.',
        details: [{ field: 'endDate', message: 'The end date must be after the start date.' }],
      },
      { status: 400 },
    )
  }

  const track = tracks.find((item) => item.trackId === body.trackId)
  if (!track) {
    return HttpResponse.json({ error: 'Track not found.' }, { status: 404 })
  }

  if (!track.isCohortTrack) {
    return HttpResponse.json(
      {
        error: 'Validation failed.',
        details: [
          { field: 'trackId', message: 'Pick a cohort track: Full stack or Mobile development.' },
        ],
      },
      { status: 400 },
    )
  }

  if (
    cohorts.some((c) => c.cohortNumber === body.cohortNumber && c.cohortId !== current?.cohortId)
  ) {
    return HttpResponse.json(
      { error: 'A cohort with this number already exists.' },
      { status: 409 },
    )
  }

  if (current && current.trackId !== body.trackId && current.trainees.length > 0) {
    return HttpResponse.json(
      { error: "This cohort already has trainees, so its track can't change." },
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
    const params = new URL(request.url).searchParams
    const status = params.get('status')
    const trackId = params.get('trackId')
    const list = cohorts
      .filter(visible)
      .filter((cohort) => !status || cohort.status === status)
      .filter((cohort) => !trackId || cohort.trackId === Number(trackId))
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
    const refused = checkCohort(body, cohort)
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

  http.post('*/api/trainees', async ({ request }) =>
    addTrainee((await request.json()) as NewTraineeBody),
  ),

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

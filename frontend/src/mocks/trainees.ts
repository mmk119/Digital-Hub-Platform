import { http, HttpResponse } from 'msw'
import type { Enrollment, TraineeListItem, TraineeProfile } from '../pages/trainees/types'
import { signedInUser } from './auth'
import { mockProfileLinks } from './myProfile'

const seedProfiles: TraineeProfile[] = [
  {
    userId: 10,
    fullName: 'Mohammad Kassem',
    email: 'mohammad.kassem@digitalhub.test',
    phone: '+1 202 555 0147',
    githubUrl: 'https://github.com/mmk119',
    linkedinUrl: 'https://www.linkedin.com/in/demo-mohammad',
    portfolioUrl: 'https://mohammad.example.com',
    bio: 'I build web applications with React and Node.js. I enjoy working on APIs and database design.',
    skills: 'Node.js, Express, TypeScript, React, PostgreSQL',
    cvFileName: 'Mohammad-Kassem-CV.pdf',
    placementStatus: null,
    attendanceRate: 95,
    absenceRate: 5,
    belowMinimum: false,
    minRate: 80,
    matchingStatus: 'NeverSent',
    company: null,
    enrollmentHistory: [
      {
        enrollmentId: 22,
        cohortId: 4,
        cohortNumber: 4,
        joinedAt: '2026-10-15',
        leftAt: null,
        status: 'InTraining',
        attendanceRate: 95,
        absenceRate: 5,
        belowMinimum: false,
      },
      {
        enrollmentId: 1,
        cohortId: 3,
        cohortNumber: 3,
        joinedAt: '2026-04-01',
        leftAt: '2026-05-10',
        status: 'Dropped',
        attendanceRate: 70,
        absenceRate: 30,
        belowMinimum: true,
      },
    ],
  },
  {
    userId: 12,
    fullName: 'Jeneen Abou Laila',
    email: 'jeneen.aboulaila@digitalhub.test',
    phone: null,
    githubUrl: null,
    linkedinUrl: null,
    portfolioUrl: null,
    bio: null,
    skills: null,
    cvFileName: null,
    placementStatus: null,
    attendanceRate: null,
    absenceRate: null,
    belowMinimum: false,
    minRate: 80,
    matchingStatus: 'NeverSent',
    company: null,
    enrollmentHistory: [
      {
        enrollmentId: 3,
        cohortId: 4,
        cohortNumber: 4,
        joinedAt: '2026-10-15',
        leftAt: null,
        status: 'InTraining',
        attendanceRate: null,
        absenceRate: null,
        belowMinimum: false,
      },
    ],
  },
]

let profiles = structuredClone(seedProfiles)

// The trainees list, one row per trainee, with every matching status once or more
function row(
  userId: number,
  fullName: string,
  cohortNumber: number,
  rates: [attendance: number | null, absence: number | null],
  matching: Pick<TraineeListItem, 'matchingStatus' | 'company'>,
  status: Enrollment['status'] = cohortNumber === 4 ? 'InTraining' : 'Graduated',
): TraineeListItem {
  const [attendanceRate, absenceRate] = rates
  return {
    userId,
    fullName,
    email: `${fullName.toLowerCase().replace(/\s+/g, '.')}@digitalhub.test`,
    trackName: 'Full stack',
    enrollmentId: userId,
    cohortId: cohortNumber,
    cohortNumber,
    joinedAt: '2026-10-15',
    leftAt: null,
    status,
    attendanceRate,
    absenceRate,
    belowMinimum: attendanceRate !== null && attendanceRate < 80,
    ...matching,
  }
}

const never = { matchingStatus: 'NeverSent', company: null } as const

export const traineeList: TraineeListItem[] = [
  row(28, 'Ahmad Sweidan', 3, [90, 10], { matchingStatus: 'OnList', company: null }),
  row(35, 'Aya Mustafa', 3, [88, 12], { matchingStatus: 'Waiting', company: null }),
  row(24, 'Bilal Odeh', 4, [40, 55.56], never),
  row(30, 'Fadi Issa', 3, [92, 8], { matchingStatus: 'Working', company: 'Olive Cloud' }),
  row(40, 'Farah Bitar', 2, [85, 15], { matchingStatus: 'NotAccepted', company: 'Phoenician Pay' }),
  row(12, 'Jeneen Abou Laila', 4, [null, null], never),
  row(10, 'Mohammad Kassem', 4, [95, 5], never),
  row(45, 'Salma Najjar', 1, [79, 21], { matchingStatus: 'NotKept', company: 'Cedar Code Studio' }),
  row(39, 'Wael Tannous', 2, [83, 17], { matchingStatus: 'Left', company: 'Phoenician Pay' }),
]

// Like the API: a trainer only sees their own cohorts
const TRAINER_COHORTS: Record<number, number[]> = { 3: [1, 2, 3, 4, 5], 4: [3, 4] }

// Tests call this so a status change in one test doesn't leak into the next
export function resetMockTrainees(): void {
  profiles = structuredClone(seedProfiles)
}

export const traineeHandlers = [
  http.get('*/api/trainees', ({ request }) => {
    const params = new URL(request.url).searchParams
    const user = signedInUser()
    if (user?.role !== 'Director' && user?.role !== 'Admin' && user?.role !== 'Trainer') {
      return HttpResponse.json({ error: "You don't have access to this." }, { status: 403 })
    }
    const scope = user.role === 'Trainer' ? (TRAINER_COHORTS[user.userId] ?? []) : null
    const search = params.get('search')?.toLowerCase() ?? ''
    const cohortId = params.get('cohortId')
    const status = params.get('matchingStatus')
    const working = params.get('working')
    const under = params.get('underMinimum')

    return HttpResponse.json({
      minRate: 80,
      data: traineeList.filter(
        (trainee) =>
          (!scope || scope.includes(trainee.cohortNumber)) &&
          `${trainee.fullName} ${trainee.email}`.toLowerCase().includes(search) &&
          (!cohortId || String(trainee.cohortId) === cohortId) &&
          (!status || trainee.matchingStatus === status) &&
          (!working || (trainee.matchingStatus === 'Working') === (working === 'true')) &&
          (!under || trainee.belowMinimum === (under === 'true')),
      ),
    })
  }),

  http.get('*/api/trainees/:id', ({ params }) => {
    const data = profiles.find((profile) => String(profile.userId) === params.id)
    if (!data) return HttpResponse.json({ error: 'Trainee not found.' }, { status: 404 })
    const mine = mockProfileLinks()
    return HttpResponse.json({
      data: data.userId === mine.userId ? { ...data, ...mine.links } : data,
    })
  }),

  // Like the real route: only the active enrollment changes, and leaving sets the left date
  http.patch('*/api/trainees/:id/enrollment', async ({ params, request }) => {
    const { status } = (await request.json()) as { status: Enrollment['status'] }
    const profile = profiles.find((item) => String(item.userId) === params.id)
    const active = profile?.enrollmentHistory.find(
      (item) => item.status === 'Enrolled' || item.status === 'InTraining',
    )
    if (!active) {
      return HttpResponse.json({ error: 'Active enrollment not found.' }, { status: 404 })
    }

    active.status = status
    active.leftAt =
      status === 'Graduated' || status === 'Dropped' ? new Date().toISOString().slice(0, 10) : null
    return HttpResponse.json({
      data: { traineeId: profile!.userId, enrollmentId: active.enrollmentId, status },
    })
  }),
]

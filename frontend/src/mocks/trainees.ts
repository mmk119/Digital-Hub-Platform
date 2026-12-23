import { http, HttpResponse } from 'msw'
import type { Enrollment, TraineeProfile } from '../pages/trainees/types'

const seedProfiles: TraineeProfile[] = [
  {
    userId: 10,
    fullName: 'Mohammad Kassem',
    email: 'mohammad.kassem@digitalhub.test',
    phone: '+1 202 555 0147',
    githubUrl: 'https://github.com/mmk119',
    bio: 'I build web applications with React and Node.js. I enjoy working on APIs and database design.',
    skills: 'Node.js, Express, TypeScript, React, PostgreSQL',
    cvFileName: 'Mohammad-Kassem-CV.pdf',
    placementStatus: null,
    attendanceRate: 95,
    enrollmentHistory: [
      {
        enrollmentId: 22,
        cohortId: 4,
        cohortNumber: 4,
        joinedAt: '2026-10-15',
        leftAt: null,
        status: 'InTraining',
        attendanceRate: 95,
      },
      {
        enrollmentId: 1,
        cohortId: 3,
        cohortNumber: 3,
        joinedAt: '2026-04-01',
        leftAt: '2026-05-10',
        status: 'Dropped',
        attendanceRate: 70,
      },
    ],
  },
  {
    userId: 12,
    fullName: 'Jeneen Abou Laila',
    email: 'jeneen.aboulaila@digitalhub.test',
    phone: null,
    githubUrl: null,
    bio: null,
    skills: null,
    cvFileName: null,
    placementStatus: null,
    attendanceRate: null,
    enrollmentHistory: [
      {
        enrollmentId: 3,
        cohortId: 4,
        cohortNumber: 4,
        joinedAt: '2026-10-15',
        leftAt: null,
        status: 'InTraining',
        attendanceRate: null,
      },
    ],
  },
]

let profiles = structuredClone(seedProfiles)

// Tests call this so a status change in one test doesn't leak into the next
export function resetMockTrainees(): void {
  profiles = structuredClone(seedProfiles)
}

export const traineeHandlers = [
  http.get('*/api/trainees/:id', ({ params }) => {
    const data = profiles.find((profile) => String(profile.userId) === params.id)
    if (!data) return HttpResponse.json({ error: 'Trainee not found.' }, { status: 404 })
    return HttpResponse.json({ data })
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

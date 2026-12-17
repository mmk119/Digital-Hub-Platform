import { http, HttpResponse } from 'msw'
import type { TraineeProfile } from '../pages/trainees/types'

const profiles: TraineeProfile[] = [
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

export const traineeHandlers = [
  http.get('*/api/trainees/:id', ({ params }) => {
    const data = profiles.find((profile) => String(profile.userId) === params.id)
    if (!data) return HttpResponse.json({ error: 'Trainee not found.' }, { status: 404 })
    return HttpResponse.json({ data })
  }),
]

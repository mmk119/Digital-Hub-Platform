// Fake GET /api/overview for tests and "npm run dev:mocks", with the same numbers as the seed.
// Like the real API: the director and the admin only, and the admin gets no hiring or placement parts.

import { http, HttpResponse } from 'msw'
import type { Overview } from '../pages/overview/overviewTypes'
import { signedInUser } from './auth'

const day = (date: string, presentOrLate: number | null, total: number | null) => ({
  date,
  presentOrLate,
  total,
})

export const overviewMock: Overview = {
  traineesInTraining: {
    total: 18,
    cohorts: [{ cohortId: 4, cohortNumber: 4, trackName: 'Full stack' }],
  },
  today: null,
  openHiringRequests: { total: 3, waitingForMatching: 2 },
  placedThisYear: { total: 5, kept: 2, inInternship: 1, notKept: 1, left: 1 },
  cohorts: [
    {
      cohortId: 4,
      cohortNumber: 4,
      trackName: 'Full stack',
      status: 'InTraining',
      startDate: '2026-10-15',
      endDate: '2027-02-12',
      traineeCount: 18,
    },
    {
      cohortId: 5,
      cohortNumber: 5,
      trackName: 'Full stack',
      status: 'Upcoming',
      startDate: '2027-03-15',
      endDate: '2027-07-16',
      traineeCount: 0,
    },
    {
      cohortId: 3,
      cohortNumber: 3,
      trackName: 'Full stack',
      status: 'Closed',
      startDate: '2026-05-18',
      endDate: '2026-09-18',
      traineeCount: 9,
    },
  ],
  week: [
    {
      cohortId: 4,
      cohortNumber: 4,
      traineeCount: 18,
      days: [
        day('2026-12-21', 17, 18),
        day('2026-12-22', 16, 18),
        day('2026-12-23', null, null),
        day('2026-12-24', null, null),
        day('2026-12-25', null, null),
      ],
    },
  ],
  needsAttention: {
    minRate: 80,
    lowAttendance: {
      total: 1,
      items: [{ traineeId: 24, fullName: 'Bilal Odeh', cohortId: 4, cohortNumber: 4, rate: 40 }],
    },
    absenceRequests: {
      total: 2,
      items: [
        {
          absenceRequestId: 4,
          traineeId: 13,
          fullName: 'Lina Haddad',
          startDate: '2026-12-30',
          endDate: '2026-12-30',
        },
        {
          absenceRequestId: 5,
          traineeId: 23,
          fullName: 'Dana Fares',
          startDate: '2026-12-31',
          endDate: '2027-01-01',
        },
      ],
    },
    waitingForMatching: {
      total: 2,
      items: [
        {
          hiringRequestId: 6,
          companyName: 'Byblos Digital Agency',
          roleTitle: 'Frontend developer',
          developersNeeded: 1,
          status: 'Open',
        },
        {
          hiringRequestId: 5,
          companyName: 'NextStep EdTech',
          roleTitle: 'Full stack trainee developer',
          developersNeeded: 2,
          status: 'Matching',
        },
      ],
    },
  },
  recentPlacements: [
    {
      placementId: 5,
      traineeId: 30,
      fullName: 'Fadi Issa',
      companyName: 'Olive Cloud',
      startDate: '2026-10-19',
      outcome: 'InInternship',
    },
    {
      placementId: 4,
      traineeId: 39,
      fullName: 'Wael Tannous',
      companyName: 'Phoenician Pay',
      startDate: '2026-06-15',
      outcome: 'Left',
    },
    {
      placementId: 3,
      traineeId: 37,
      fullName: 'Karim Aoun',
      companyName: 'Phoenician Pay',
      startDate: '2026-06-15',
      outcome: 'Kept',
    },
  ],
}

// What the admin gets: the same page without the hiring and placement parts
export function forAdmin(overview: Overview): Overview {
  return {
    ...overview,
    openHiringRequests: null,
    placedThisYear: null,
    recentPlacements: null,
    needsAttention: { ...overview.needsAttention, waitingForMatching: null },
  }
}

export const overviewHandlers = [
  http.get('*/api/overview', () => {
    const user = signedInUser()
    if (!user) {
      return HttpResponse.json({ error: 'Authentication required.' }, { status: 401 })
    }
    if (user.role !== 'Director' && user.role !== 'Admin') {
      return HttpResponse.json({ error: "You don't have access to this." }, { status: 403 })
    }
    return HttpResponse.json({
      data: user.role === 'Director' ? overviewMock : forAdmin(overviewMock),
    })
  }),
]

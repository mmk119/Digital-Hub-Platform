import { http, HttpResponse } from 'msw'
import { beirutToday } from '../pages/overview/overviewTypes'
import type { Stipend } from '../pages/stipend/types'
import { signedInUser } from './auth'
import { traineeList } from './trainees'

const trainerCohorts: Record<number, number[]> = {
  3: [1, 2, 3, 4, 5],
  4: [3, 4],
  5: [3, 4],
  6: [3, 4],
  7: [1, 2, 3, 4],
  8: [3, 4],
}

function mockStipend(request: Request, traineeId: number) {
  const params = new URL(request.url).searchParams
  const month = params.get('month') ?? beirutToday().slice(0, 7)
  if (
    !/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
    [...params.keys()].some((key) => key !== 'month')
  ) {
    return HttpResponse.json({ error: 'Validation failed.' }, { status: 400 })
  }
  // Illustrative, not real earnings. Older months have no fixture days.
  const sample: Stipend['days'] = [
    { date: `${month}-01`, status: 'Present', arrivalTime: null, amount: 7.5 },
    { date: `${month}-02`, status: 'Late', arrivalTime: '10:30', amount: 5.89 },
  ]
  const days =
    month === beirutToday().slice(0, 7) && traineeId !== 24
      ? sample.filter((day) => day.date <= beirutToday())
      : []
  const data: Stipend = {
    month,
    total: days.reduce((sum, day) => sum + Math.round(day.amount * 100), 0) / 100,
    fullDays: days.filter((day) => day.status === 'Present').length,
    lateDays: days.filter((day) => day.status === 'Late').length,
    absentDays: 0,
    excusedDays: 0,
    partial: false,
    days,
  }
  return HttpResponse.json({ data })
}

export const stipendHandlers = [
  http.get('*/api/me/stipend', ({ request }) => {
    const user = signedInUser()
    if (!user) return HttpResponse.json({ error: 'Authentication required.' }, { status: 401 })
    if (user.role !== 'Trainee')
      return HttpResponse.json({ error: "You don't have access to this." }, { status: 403 })
    return mockStipend(request, user.userId)
  }),
  http.get('*/api/trainees/:id/stipend', ({ request, params }) => {
    const user = signedInUser()
    if (!user) return HttpResponse.json({ error: 'Authentication required.' }, { status: 401 })
    if (user.role !== 'Director' && user.role !== 'Admin' && user.role !== 'Trainer') {
      return HttpResponse.json({ error: "You don't have access to this." }, { status: 403 })
    }
    const id = Number(params.id)
    const trainee = traineeList.find((row) => row.userId === id)
    if (
      !trainee ||
      (user.role === 'Trainer' && !(trainerCohorts[user.userId] ?? []).includes(trainee.cohortId))
    ) {
      return HttpResponse.json({ error: 'Trainee not found.' }, { status: 404 })
    }
    return mockStipend(request, id)
  }),
]

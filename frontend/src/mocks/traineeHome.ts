import { http, HttpResponse } from 'msw'
import type { TraineeHome } from '../pages/home/types'
import { signedInUser } from './auth'

export const traineeHomeHandlers = [
  http.get('*/api/me/home', () => {
    const user = signedInUser()
    if (!user) return HttpResponse.json({ error: 'Authentication required.' }, { status: 401 })
    if (user.role !== 'Trainee') {
      return HttpResponse.json({ error: "You don't have access to this." }, { status: 403 })
    }

    const data: TraineeHome = {
      fullName: user.fullName,
      cohortName: 'Cohort 4',
      today: user.userId === 12 ? { status: 'Present', mode: 'Onsite' } : null,
      rate: user.userId === 24 ? 44.4 : 90,
      minRate: 80,
      pendingAbsenceRequests: user.userId === 12 ? 1 : 0,
      placement: { stage: 'NotMatched', companyName: null },
    }
    return HttpResponse.json({ data })
  }),
]

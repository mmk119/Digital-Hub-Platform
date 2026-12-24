import { http, HttpResponse } from 'msw'
import { absenceSchema } from '../pages/attendance/absenceRules'
import type { MyAbsenceRequest, MyAttendance } from '../pages/attendance/myAttendanceTypes'
import { signedInUser } from './auth'

const history = new Map<number, MyAbsenceRequest[]>()

export function resetMockMyAttendance() {
  history.clear()
}

export const myAttendanceHandlers = [
  http.get('*/api/me/attendance', ({ request }) => {
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Beirut' }).format(new Date())
    const month = new URL(request.url).searchParams.get('month')
    const data: MyAttendance = { days: [], rate: null, minRate: 80 }
    if (month === today.slice(0, 7)) {
      data.days.push({ date: today, mode: 'Onsite', status: 'Present', arrivalTime: null })
      data.rate = 100
    }
    return HttpResponse.json({ data })
  }),
  http.get('*/api/me/absence-requests', () => {
    const user = signedInUser()
    if (!user) return HttpResponse.json({ error: 'Sign in first.' }, { status: 401 })
    return HttpResponse.json({ data: history.get(user.userId) ?? [] })
  }),
  http.post('*/api/me/absence-requests', async ({ request }) => {
    const user = signedInUser()
    if (!user) return HttpResponse.json({ error: 'Sign in first.' }, { status: 401 })
    const parsed = absenceSchema.safeParse(await request.json())
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        field: String(issue.path[0]),
        message: issue.message,
      }))
      return HttpResponse.json({ error: 'Check the request.', details }, { status: 400 })
    }
    const requests = history.get(user.userId) ?? []
    const data: MyAbsenceRequest = {
      ...parsed.data,
      id: requests.length + 1,
      status: 'Pending',
      reviewedBy: null,
      reviewedByName: null,
      reviewedAt: null,
      createdAt: new Date().toISOString(),
    }
    history.set(user.userId, [data, ...requests])
    return HttpResponse.json({ data }, { status: 201 })
  }),
]

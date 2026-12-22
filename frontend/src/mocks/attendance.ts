// Attendance module: an in-memory class for the trainer demo.
import { http, HttpResponse } from 'msw'
import type { Absence, Decision } from '../pages/attendance/absence'
const requests: Absence[] = []
import type { Day, Entry } from '../pages/attendance/attendance'

const names = ['Mohammad Kassem', 'Lina Saleh', 'Jeneen Abou Laila', 'Nour Ahmad']
function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Beirut' }).format(new Date())
}
function draft(): Day {
  return {
    date: today(),
    dayId: null,
    cohortId: 4,
    mode: 'Onsite',
    records: names.map((fullName, i) => ({
      traineeId: 10 + i,
      fullName,
      status: i === 3 ? 'Excused' : null,
      arrivalTime: null,
    })),
  }
}
let day = draft()
async function save(request: Request) {
  const input = (await request.json()) as Pick<Day, 'date' | 'mode' | 'records'>
  const creating = day.dayId === null
  const records: Entry[] = day.records.map((row) => {
    const value = input.records.find((item) => item.traineeId === row.traineeId)
    return { ...row, ...value }
  })
  day = { ...day, mode: input.mode, dayId: 1, records }
  return HttpResponse.json({ data: day }, { status: creating ? 201 : 200 })
}
export const attendanceHandlers = [
  http.get('*/api/me/absence-requests', () =>
    HttpResponse.json({ data: requests.filter((row) => row.traineeId === 12) }),
  ),
  http.post('*/api/me/absence-requests', async ({ request }) => {
    const { startDate, endDate, reason } = (await request.json()) as Pick<
      Absence,
      'startDate' | 'endDate' | 'reason'
    >
    const row: Absence = {
      startDate,
      endDate,
      reason,
      id: requests.length + 1,
      traineeId: 12,
      fullName: names[2],
      cohortId: 4,
      cohortNumber: 4,
      status: 'Pending',
      reviewedBy: null,
      reviewedAt: null,
    }
    requests.unshift(row)
    return HttpResponse.json({ data: row }, { status: 201 })
  }),
  http.get('*/api/absence-requests', ({ request }) => {
    const q = new URL(request.url).searchParams
    return HttpResponse.json({
      data: requests.filter(
        (r) =>
          (!q.get('status') || q.get('status') === r.status) &&
          (!q.get('cohortId') || q.get('cohortId') === String(r.cohortId)),
      ),
    })
  }),
  http.patch('*/api/absence-requests/:id', async ({ request, params }) => {
    const row = requests.find((r) => r.id === Number(params.id))
    if (!row) return HttpResponse.json({ error: 'Request not found.' }, { status: 404 })
    if (row.status !== 'Pending')
      return HttpResponse.json({ error: 'Already reviewed.' }, { status: 409 })
    const { status } = (await request.json()) as { status: Decision }
    row.status = status
    row.reviewedAt = new Date().toISOString()
    row.reviewedBy = 3
    if (status === 'Approved' && row.startDate <= day.date && row.endDate >= day.date) {
      const mark = day.records.find((r) => r.traineeId === row.traineeId)
      if (mark && (!day.dayId || mark.status === 'Absent')) mark.status = 'Excused'
    }
    return HttpResponse.json({ data: row })
  }),
  http.get('*/api/cohorts/:id/register', ({ params, request }) => {
    const month = new URL(request.url).searchParams.get('month')
    if (params.id !== '4' || month !== '2026-12')
      return HttpResponse.json({ data: { days: [], minRate: 80, trainees: [] } })
    const days = ['01', '02', '03', '04', '07'].map((d, i) => ({
      date: '2026-12-' + d,
      mode: i === 1 ? 'Remote' : 'Onsite',
    }))
    const trainees = [
      {
        traineeId: 24,
        fullName: 'Bilal Odeh',
        rate: 40,
        statuses: ['Present', 'Late', 'Absent', 'Excused', 'Absent'],
      },
      {
        traineeId: 12,
        fullName: 'Jeneen Abou Laila',
        rate: 80,
        statuses: ['Present', 'Present', 'Late', 'Present', 'Absent'],
      },
    ].map(({ statuses, ...person }) => ({
      ...person,
      marks: Object.fromEntries(days.map(({ date }, i) => [date, statuses[i]])),
    }))
    return HttpResponse.json({ data: { days, minRate: 80, trainees } })
  }),
  http.get('*/api/me/attendance-cohorts', () =>
    HttpResponse.json({ data: [{ cohortId: 4, cohortNumber: 4, today: today() }] }),
  ),
  http.get('*/api/cohorts/4/attendance-days/:date', () => {
    if (day.date !== today()) day = draft()
    return HttpResponse.json({ data: day })
  }),
  http.post('*/api/cohorts/4/attendance-days', ({ request }) =>
    day.dayId
      ? HttpResponse.json({ error: 'Attendance for this day is already taken.' }, { status: 409 })
      : save(request),
  ),
  http.put('*/api/attendance-days/1', ({ request }) => save(request)),
]

// Attendance module: an in-memory class for the trainer demo.
import { http, HttpResponse } from 'msw'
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

// Attendance module: an in-memory class for the trainer demo.
import { http, HttpResponse } from 'msw'
import type { Day, Entry } from '../pages/attendance/attendance'
import { signedInUser } from './auth'
import { excelFile } from './excelFile'
import { holidayOn } from './holidays'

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
    holiday: null,
    records: names.map((fullName, i) => ({
      traineeId: 10 + i,
      fullName,
      status: i === 3 ? 'Excused' : null,
      arrivalTime: null,
      // Nour has an approved absence request for today, so she starts Excused and is locked
      approvedLeave: i === 3,
    })),
  }
}
let day = draft()
async function save(request: Request) {
  const input = (await request.json()) as Pick<Day, 'date' | 'mode' | 'records'>
  const creating = day.dayId === null
  const holiday = holidayOn(input.date)
  if (holiday)
    return HttpResponse.json(
      { error: `${holiday.name} is a holiday, so attendance isn't taken.` },
      { status: 400 },
    )
  // The same leave rules as the API (SCRUM-98), with the error on the row
  const details = input.records.flatMap((record, index) => {
    const onLeave = day.records.find((row) => row.traineeId === record.traineeId)?.approvedLeave
    const field = `records.${index}.status`
    if (record.status === 'Excused' && !onLeave)
      return [{ field, message: 'Excused comes only from an approved absence request.' }]
    if (record.status !== 'Excused' && onLeave)
      return [{ field, message: 'This trainee has an approved absence for this day.' }]
    return []
  })
  if (details.length) {
    const error =
      details.length === 1 ? details[0].message : 'Some marks need fixing. Check the marked rows.'
    return HttpResponse.json({ error, details }, { status: 400 })
  }
  const records: Entry[] = day.records.map((row) => {
    const value = input.records.find((item) => item.traineeId === row.traineeId)
    return { ...row, ...value, approvedLeave: row.approvedLeave }
  })
  day = { ...day, mode: input.mode, dayId: 1, records }
  return HttpResponse.json({ data: day }, { status: creating ? 201 : 200 })
}
export const attendanceHandlers = [
  // SCRUM-38: the register as an Excel file; like the page, only staff who can read it
  http.get('*/api/cohorts/:id/register/export', ({ params, request }) => {
    const role = signedInUser()?.role
    if (role !== 'Director' && role !== 'Admin' && role !== 'Trainer') {
      return HttpResponse.json({ error: "You don't have access to this." }, { status: 403 })
    }
    const month = new URL(request.url).searchParams.get('month')
    return excelFile(`Cohort-${String(params.id)}-attendance-${month}.xlsx`)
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
      // The arrival time of each Late day
      arrivals: Object.fromEntries(
        days.flatMap(({ date }, i) => (statuses[i] === 'Late' ? [[date, '10:30']] : [])),
      ),
    }))
    return HttpResponse.json({ data: { days, minRate: 80, trainees } })
  }),
  http.get('*/api/me/attendance-cohorts', () =>
    HttpResponse.json({ data: [{ cohortId: 4, cohortNumber: 4, today: today() }] }),
  ),
  http.get('*/api/cohorts/4/attendance-days/:date', () => {
    if (day.date !== today()) day = draft()
    return HttpResponse.json({ data: { ...day, holiday: holidayOn(day.date) } })
  }),
  http.post('*/api/cohorts/4/attendance-days', ({ request }) =>
    day.dayId
      ? HttpResponse.json({ error: 'Attendance for this day is already taken.' }, { status: 409 })
      : save(request),
  ),
  http.put('*/api/attendance-days/1', ({ request }) => save(request)),
]

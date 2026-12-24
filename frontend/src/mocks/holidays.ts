// Holidays (SCRUM-99): the list in memory, with the same rules and messages as the API.
import { http, HttpResponse } from 'msw'
import { holidaySchema, type Holiday } from '../pages/holidays/holidayRules'
import { signedInUser } from './auth'

const seeded: Holiday[] = [
  { date: '2026-11-22', name: 'Independence Day' },
  { date: '2026-12-25', name: 'Christmas' },
  { date: '2027-01-01', name: 'New Year' },
  { date: '2027-01-06', name: 'Armenian Christmas' },
]
let holidays = [...seeded]

export function resetMockHolidays(list: Holiday[] = seeded) {
  holidays = [...list]
}

// The holiday on that date, or null; the attendance mock asks too
export function holidayOn(date: string): Holiday | null {
  return holidays.find((h) => h.date === date) ?? null
}

function office() {
  const role = signedInUser()?.role
  if (!role) return HttpResponse.json({ error: 'Authentication required.' }, { status: 401 })
  if (role !== 'Director' && role !== 'Admin')
    return HttpResponse.json({ error: "You don't have access to this." }, { status: 403 })
  return null
}

export const holidayHandlers = [
  http.get('*/api/holidays', () => {
    if (!signedInUser())
      return HttpResponse.json({ error: 'Authentication required.' }, { status: 401 })
    const data = [...holidays].sort((a, b) => (a.date < b.date ? -1 : 1))
    return HttpResponse.json({ data })
  }),
  http.post('*/api/holidays', async ({ request }) => {
    const denied = office()
    if (denied) return denied
    const parsed = holidaySchema.safeParse(await request.json())
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        field: String(issue.path[0]),
        message: issue.message,
      }))
      return HttpResponse.json({ error: 'Validation failed.', details }, { status: 400 })
    }
    if (holidayOn(parsed.data.date)) {
      const message = 'This day is already a holiday.'
      return HttpResponse.json(
        { error: message, details: [{ field: 'date', message }] },
        { status: 409 },
      )
    }
    holidays.push(parsed.data)
    return HttpResponse.json({ data: parsed.data }, { status: 201 })
  }),
  http.delete('*/api/holidays/:date', ({ params }) => {
    const denied = office()
    if (denied) return denied
    const holiday = holidayOn(String(params.date))
    if (!holiday) return HttpResponse.json({ error: "This day isn't a holiday." }, { status: 404 })
    holidays = holidays.filter((h) => h !== holiday)
    return HttpResponse.json({ data: holiday })
  }),
]

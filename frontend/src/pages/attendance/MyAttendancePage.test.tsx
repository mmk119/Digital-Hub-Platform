import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test, vi } from 'vitest'
import { server } from '../../mocks/server'
import { mockSignIn } from '../../mocks/auth'
import type { AuthUser } from '../../auth/roles'
import { AuthContext } from '../../auth/AuthContext'
import MyAttendancePage from './MyAttendancePage'
import { earliestAbsenceDate } from './absenceRules'
import type { MyAttendance, MyAbsenceRequest } from './myAttendanceTypes'

const today = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Beirut',
}).format(new Date())

const currentMonth = today.slice(0, 7)

const nextDate = new Date(`${today}T00:00:00Z`)
nextDate.setUTCDate(nextDate.getUTCDate() + 1)

const tomorrow = nextDate.toISOString().slice(0, 10)

const attendance: MyAttendance = {
  days: [
    {
      date: `${currentMonth}-01`,
      mode: 'Onsite',
      status: 'Present',
      arrivalTime: null,
    },
    {
      date: `${currentMonth}-02`,
      mode: 'Remote',
      status: 'Late',
      arrivalTime: '09:15',
    },
    {
      date: `${currentMonth}-03`,
      mode: 'Onsite',
      status: 'Absent',
      arrivalTime: null,
    },
  ],
  rate: 66.7,
  minRate: 80,
}

const pendingRequest: MyAbsenceRequest = {
  id: 1,
  startDate: today,
  endDate: today,
  reason: 'I have a medical appointment.',
  status: 'Pending',
  reviewedBy: null,
  reviewedByName: null,
  reviewedAt: null,
  createdAt: `${today} 08:05:00`,
}

const user: AuthUser = {
  userId: 12,
  fullName: 'Jeneen Abou Laila',
  role: 'Trainee',
  email: 'jeneen.aboulaila@digitalhub.test',
  isLead: false,
}

function openPage(attendanceData: MyAttendance = attendance, requests: MyAbsenceRequest[] = []) {
  const months: (string | null)[] = []
  server.use(
    http.get('*/api/me/attendance', ({ request }) => {
      const month = new URL(request.url).searchParams.get('month')
      months.push(month)
      return HttpResponse.json({
        data: month === currentMonth ? attendanceData : { days: [], rate: null, minRate: 80 },
      })
    }),
  )
  if (requests.length)
    server.use(http.get('*/api/me/absence-requests', () => HttpResponse.json({ data: requests })))

  renderPage()
  return months
}

function renderPage() {
  mockSignIn(user.userId)
  render(
    <AuthContext.Provider
      value={{
        user,
        signIn: vi.fn(),
        signOut: vi.fn(),
      }}
    >
      <MyAttendancePage />
    </AuthContext.Provider>,
  )
}

async function openAbsencePanel() {
  fireEvent.click(
    await screen.findByRole('button', {
      name: 'Request an absence',
    }),
  )

  return screen.findByRole('dialog')
}

function fillForm(panel: HTMLElement, startDate: string, endDate: string, reason: string) {
  fireEvent.change(within(panel).getByLabelText('From'), {
    target: { value: startDate },
  })

  fireEvent.change(within(panel).getByLabelText('To'), {
    target: { value: endDate },
  })

  fireEvent.change(within(panel).getByLabelText('Reason'), {
    target: { value: reason },
  })
}

test('loads the current month and history with the shared demo handlers', async () => {
  renderPage()
  await screen.findByText('Attendance: 100%')
  await screen.findByText('No absence requests yet.')
})

// 1. Load personal attendance.
test('requests attendance for the current month without a trainee ID', async () => {
  const months = openPage()

  await screen.findByText('Attendance: 66.7%')

  expect(months).toEqual([currentMonth])
})

test('shows no rate or warning for an excused-only month', async () => {
  openPage({
    ...attendance,
    days: [{ date: today, mode: 'Onsite', status: 'Excused', arrivalTime: null }],
    rate: null,
  })
  await screen.findByText('No rate yet')
  expect(screen.queryByRole('progressbar')).toBeNull()
  expect(screen.queryByText(/Your attendance is below/)).toBeNull()
})

test('explains how unmarked days affect the rate', async () => {
  openPage({
    ...attendance,
    days: [{ date: today, mode: 'Onsite', status: null, arrivalTime: null }],
    rate: 0,
  })
  await screen.findByText(/Not marked.*count as absent/)
  expect(screen.getByText('Attendance: 0%')).toBeTruthy()
})

// 2. Display attendance information.
test('shows attendance marks, modes and arrival time', async () => {
  openPage()

  await screen.findByText('Attendance: 66.7%')

  expect(screen.getAllByText('Present').length).toBeGreaterThan(0)
  expect(screen.getAllByText('Late').length).toBeGreaterThan(0)
  expect(screen.getAllByText('Absent').length).toBeGreaterThan(0)
  expect(screen.getAllByText('Remote').length).toBeGreaterThan(0)
  expect(screen.getAllByText('Onsite').length).toBeGreaterThan(0)
  expect(screen.getAllByText(/09:15/).length).toBeGreaterThan(0)
})

// 3. Display the configured minimum attendance rate.
test('shows the attendance rate and minimum threshold', async () => {
  openPage()

  expect(await screen.findByText('Attendance: 66.7%')).toBeTruthy()

  expect(screen.getByText('Minimum: 80%')).toBeTruthy()

  const progress = screen.getByRole('progressbar')

  expect(progress.getAttribute('aria-valuenow')).toBe('66.7')
})

// 4. Warn when attendance is below the minimum.
test('shows a warning when attendance is below the minimum', async () => {
  openPage()

  expect(await screen.findByText('Your attendance is below the 80% minimum.')).toBeTruthy()
})

// 5. Do not warn when attendance equals the minimum.
test('does not show a warning at the minimum attendance rate', async () => {
  openPage({
    ...attendance,
    rate: 80,
    minRate: 80,
  })

  await screen.findByText('Attendance: 80%')

  expect(screen.queryByText(/Your attendance is below/)).toBeNull()
})

// 6. Empty attendance month.
test('shows an empty state when no attendance exists', async () => {
  openPage({
    days: [],
    rate: null,
    minRate: 80,
  })

  expect(await screen.findByText('No attendance recorded this month.')).toBeTruthy()

  expect(screen.queryByRole('progressbar')).toBeNull()
})

// 7. Change the selected month.
test('loads the previous month when changing months', async () => {
  const months = openPage()

  await screen.findByText('Attendance: 66.7%')

  const previousDate = new Date(`${currentMonth}-01T00:00:00Z`)

  previousDate.setUTCMonth(previousDate.getUTCMonth() - 1)

  const previousMonth = previousDate.toISOString().slice(0, 7)

  fireEvent.click(
    screen.getByRole('button', {
      name: 'Previous month',
    }),
  )

  await screen.findByText('No attendance recorded this month.')

  expect(months).toEqual([currentMonth, previousMonth])

  expect(screen.getByRole('button', { name: 'Next month' })).toBeTruthy()
})

// 8. Open the absence request form.
test('opens the absence form with a disabled submit button', async () => {
  openPage()

  const panel = await openAbsencePanel()

  expect(within(panel).getByLabelText('From')).toBeTruthy()
  expect(within(panel).getByLabelText('To')).toBeTruthy()
  expect(within(panel).getByLabelText('Reason')).toBeTruthy()

  const button = within(panel).getByRole('button', {
    name: 'Send request',
  })

  expect(button.hasAttribute('disabled')).toBe(true)
})

// 9. Required by SCRUM-84: short reasons keep the button disabled.
test('keeps Send request disabled with a short reason', async () => {
  openPage()

  const panel = await openAbsencePanel()

  fillForm(panel, today, today, 'Sick')

  expect(await within(panel).findByText('Write a reason of 10 to 500 characters.')).toBeTruthy()

  expect(within(panel).getByText('4/500')).toBeTruthy()

  const button = within(panel).getByRole('button', {
    name: 'Send request',
  })

  expect(button.hasAttribute('disabled')).toBe(true)
})

// 10. Required by SCRUM-84: validate the end date.
test('shows an error when the end date is before the start date', async () => {
  openPage()

  const panel = await openAbsencePanel()

  fillForm(panel, tomorrow, today, 'I have a medical appointment.')

  expect(await within(panel).findByText('End date must be on or after start date.')).toBeTruthy()

  const button = within(panel).getByRole('button', {
    name: 'Send request',
  })

  expect(button.hasAttribute('disabled')).toBe(true)
})

// 11. Verify the minimum allowed start date.
test('sets the minimum start date to seven days ago', async () => {
  openPage()

  const panel = await openAbsencePanel()

  const from = within(panel).getByLabelText('From')

  expect(from.getAttribute('min')).toBe(earliestAbsenceDate())
})

// 12. Submit a valid request and refresh the history.
test('submits an absence request and displays Pending in history', async () => {
  openPage()

  const panel = await openAbsencePanel()

  fillForm(panel, today, today, 'I have a medical appointment.')

  const button = within(panel).getByRole('button', {
    name: 'Send request',
  })

  await waitFor(() => {
    expect(button.hasAttribute('disabled')).toBe(false)
  })

  fireEvent.click(button)

  expect(
    await screen.findByText('Absence request submitted successfully. Status: Pending.'),
  ).toBeTruthy()

  expect(screen.queryByRole('dialog')).toBeNull()

  const table = await screen.findByRole('table', {
    name: 'My absence requests',
  })

  expect(within(table).getByText(pendingRequest.reason)).toBeTruthy()
  expect(within(table).getByText('Pending')).toBeTruthy()
  expect(within(table).getByText('Awaiting review')).toBeTruthy()
})

// 13. Display API validation errors under the correct field.
test('shows a 400 API error under the start date field', async () => {
  openPage()

  const message = 'You can request an absence for the last 7 days at most.'

  server.use(
    http.post('*/api/me/absence-requests', () =>
      HttpResponse.json(
        { error: message, details: [{ field: 'startDate', message }] },
        { status: 400 },
      ),
    ),
  )

  const panel = await openAbsencePanel()

  fillForm(panel, today, today, 'I have a medical appointment.')

  const button = within(panel).getByRole('button', {
    name: 'Send request',
  })

  await waitFor(() => {
    expect(button.hasAttribute('disabled')).toBe(false)
  })

  fireEvent.click(button)

  expect(await within(panel).findByText(message)).toBeTruthy()

  const from = within(panel).getByLabelText('From')

  expect(from.getAttribute('aria-invalid')).toBe('true')
  expect(screen.getByRole('dialog')).toBeTruthy()
})

// 14. Display previous absence requests.
test('shows previous absence requests and reviewer names', async () => {
  openPage(attendance, [
    {
      ...pendingRequest,
      status: 'Approved',
      reviewedBy: 3,
      reviewedByName: 'Rim Al Mahmoud',
      reviewedAt: `${today} 10:00:00`,
    },
  ])

  const table = await screen.findByRole('table', {
    name: 'My absence requests',
  })

  expect(within(table).getByText('Approved')).toBeTruthy()

  expect(within(table).getByText('Rim Al Mahmoud')).toBeTruthy()

  expect(within(table).getByText('I have a medical appointment.')).toBeTruthy()
})

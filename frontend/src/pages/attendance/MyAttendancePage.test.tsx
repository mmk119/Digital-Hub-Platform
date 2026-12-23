import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { api, ApiError } from '../../api/client'
import { AuthContext } from '../../auth/AuthContext'
import MyAttendancePage from './MyAttendancePage'
import { earliestAbsenceDate } from './absenceRules'
import type { MyAttendance, MyAbsenceRequest } from './myAttendanceTypes'

afterEach(() => {
  vi.restoreAllMocks()
})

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

function openPage(attendanceData: MyAttendance = attendance, requests: MyAbsenceRequest[] = []) {
  const user = {
    userId: 12,
    fullName: 'Jeneen Abou Laila',
    role: 'Trainee' as const,
    email: 'jeneen.aboulaila@digitalhub.test',
    isLead: false,
  }

  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValueOnce({ data: attendanceData })
    .mockResolvedValueOnce({ data: requests })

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

  return get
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

// 1. Load personal attendance.
test('requests attendance for the current month without a trainee ID', async () => {
  const get = openPage()

  await screen.findByText('Attendance: 66.7%')

  expect(get).toHaveBeenCalledWith(
    '/me/attendance',
    expect.objectContaining({
      query: { month: currentMonth },
    }),
  )

  expect(get).toHaveBeenCalledWith(
    '/me/absence-requests',
    expect.objectContaining({
      signal: expect.anything(),
    }),
  )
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
  const get = openPage()

  await screen.findByText('Attendance: 66.7%')

  const previousDate = new Date(`${currentMonth}-01T00:00:00Z`)

  previousDate.setUTCMonth(previousDate.getUTCMonth() - 1)

  const previousMonth = previousDate.toISOString().slice(0, 7)

  get.mockResolvedValueOnce({
    data: {
      days: [],
      rate: null,
      minRate: 80,
    },
  })

  fireEvent.click(
    screen.getByRole('button', {
      name: 'Previous month',
    }),
  )

  await screen.findByText('No attendance recorded this month.')

  expect(get).toHaveBeenLastCalledWith(
    '/me/attendance',
    expect.objectContaining({
      query: { month: previousMonth },
    }),
  )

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
  const get = openPage()

  const post = vi.spyOn(api, 'post').mockResolvedValue({
    data: pendingRequest,
  })

  const panel = await openAbsencePanel()

  fillForm(panel, today, today, 'I have a medical appointment.')

  const button = within(panel).getByRole('button', {
    name: 'Send request',
  })

  await waitFor(() => {
    expect(button.hasAttribute('disabled')).toBe(false)
  })

  get.mockResolvedValueOnce({
    data: [pendingRequest],
  })

  fireEvent.click(button)

  await waitFor(() => {
    expect(post).toHaveBeenCalledWith('/me/absence-requests', {
      startDate: today,
      endDate: today,
      reason: 'I have a medical appointment.',
    })
  })

  expect(
    await screen.findByText('Absence request submitted successfully. Status: Pending.'),
  ).toBeTruthy()

  expect(screen.queryByRole('dialog')).toBeNull()

  const table = await screen.findByRole('table', {
    name: 'My absence requests',
  })

  expect(within(table).getByText('Pending')).toBeTruthy()
  expect(within(table).getByText('Awaiting review')).toBeTruthy()
})

// 13. Display API validation errors under the correct field.
test('shows a 400 API error under the start date field', async () => {
  openPage()

  const message = 'You can request an absence for the last 7 days at most.'

  vi.spyOn(api, 'post').mockRejectedValue(
    new ApiError(400, message, [
      {
        field: 'startDate',
        message,
      },
    ]),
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

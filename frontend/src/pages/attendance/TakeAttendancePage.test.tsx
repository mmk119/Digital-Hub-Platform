// Attendance page: prove the draft, time rule and same-day correction flow.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { api, ApiError } from '../../api/client'
import { AuthContext } from '../../auth/AuthContext'
import { resetMockHolidays } from '../../mocks/holidays'
import { renderApp } from '../../test/renderApp'
import { todayInBeirut } from '../holidays/holidayRules'
import { nowInBeirut } from './attendanceRules'
import TakeAttendancePage from './TakeAttendancePage'

afterEach(() => {
  vi.restoreAllMocks()
})

const day = {
  cohortId: 4,
  dayId: null,
  date: '2026-12-18',
  mode: 'Onsite',
  records: [
    { traineeId: 10, fullName: 'Alex', status: null, arrivalTime: null, approvedLeave: false },
    // Bea has an approved absence request for today, so she is locked as Excused
    { traineeId: 11, fullName: 'Bea', status: 'Excused', arrivalTime: null, approvedLeave: true },
  ],
}
async function openPage(start: object = day) {
  const user = {
    userId: 3,
    fullName: 'Rim Al Mahmoud',
    email: 'rim@example.test',
    role: 'Trainer' as const,
    isLead: true,
  }
  vi.spyOn(api, 'get')
    .mockResolvedValueOnce({ data: [{ cohortId: 4, cohortNumber: 4, today: day.date }] })
    .mockResolvedValueOnce({ data: start })
  render(
    <AuthContext.Provider value={{ user, signIn: vi.fn(), signOut: vi.fn() }}>
      <TakeAttendancePage />
    </AuthContext.Provider>,
  )
  await screen.findByText('Alex')
}
test('Keeps approved absences, requires a time and corrects the saved day', async () => {
  const saved = {
    ...day,
    dayId: 7,
    mode: 'Remote',
    records: [{ ...day.records[0], status: 'Late', arrivalTime: '09:15' }, day.records[1]],
  }
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: saved })
  const put = vi.spyOn(api, 'put').mockResolvedValue({ data: saved })
  await openPage()
  const save = screen.getByText('Save attendance')
  expect(save.hasAttribute('disabled')).toBe(true)
  fireEvent.click(screen.getByText('Mark everyone present'))
  screen.getByText('1 present, 0 late, 0 absent, 1 excused')
  fireEvent.click(screen.getByText('Remote'))
  const alex = within(screen.getByRole('group', { name: 'Alex' }))
  fireEvent.click(alex.getByText('Late'))
  // Late starts at the time it is now, with the cursor in the box to fix it
  const time = screen.getByLabelText(/Arrival time/)
  expect(time).toHaveValue(nowInBeirut())
  await waitFor(() => expect(time).toHaveFocus())
  fireEvent.change(time, { target: { value: '' } })
  expect(save.hasAttribute('disabled')).toBe(true)
  fireEvent.change(time, { target: { value: '09:15' } })
  fireEvent.click(save)
  await screen.findByText('Attendance saved.')
  expect(post).toHaveBeenCalledWith('/cohorts/4/attendance-days', {
    date: day.date,
    mode: 'Remote',
    records: [
      { traineeId: 10, status: 'Late', arrivalTime: '09:15' },
      { traineeId: 11, status: 'Excused', arrivalTime: null },
    ],
  })
  // Saved and unchanged: nothing to save, and no row is marked
  const saveChanges = screen.getByRole('button', { name: 'Save changes' })
  expect(saveChanges).toBeDisabled()
  expect(screen.queryByText('Changed')).toBeNull()

  fireEvent.click(alex.getByText('Absent'))
  expect(screen.queryByLabelText(/Arrival time/)).toBeNull()
  expect(saveChanges).toBeEnabled()
  expect(screen.getByText('Changed')).toBeInTheDocument()
  fireEvent.click(saveChanges)
  await screen.findByText('Attendance saved.')
  expect(put).toHaveBeenCalledWith(
    '/attendance-days/7',
    expect.objectContaining({
      records: expect.arrayContaining([{ traineeId: 10, status: 'Absent', arrivalTime: null }]),
    }),
  )
})
test('Offers to reload when another trainer took attendance first', async () => {
  vi.spyOn(api, 'post').mockRejectedValue(
    new ApiError(409, 'Attendance for this day is already taken.'),
  )
  await openPage()
  fireEvent.click(screen.getByText('Mark everyone present'))
  fireEvent.click(screen.getByText('Save attendance'))
  await screen.findByText('Load saved attendance')
  screen.getByText('Attendance for this day is already taken.')
})

test('Save changes only works when something really changed, and the changed row is marked', async () => {
  const saved = {
    ...day,
    dayId: 7,
    records: [{ ...day.records[0], status: 'Present' }, day.records[1]],
  }
  vi.spyOn(api, 'get')
    .mockResolvedValueOnce({ data: [{ cohortId: 4, cohortNumber: 4, today: day.date }] })
    .mockResolvedValueOnce({ data: saved })
  const user = {
    userId: 3,
    fullName: 'Rim Al Mahmoud',
    email: 'rim@example.test',
    role: 'Trainer' as const,
    isLead: true,
  }
  render(
    <AuthContext.Provider value={{ user, signIn: vi.fn(), signOut: vi.fn() }}>
      <TakeAttendancePage />
    </AuthContext.Provider>,
  )
  await screen.findByText('Alex')
  const saveChanges = screen.getByRole('button', { name: 'Save changes' })
  expect(saveChanges).toBeDisabled()
  screen.getByText('No changes to save.')

  const alex = within(screen.getByRole('group', { name: 'Alex' }))
  fireEvent.click(alex.getByText('Absent'))
  expect(saveChanges).toBeEnabled()
  const row = screen.getByText('Alex').closest('li')
  expect(row?.className).toContain('border-brand/50')
  screen.getByText('Changed')

  // Back to the saved mark: no change any more
  fireEvent.click(alex.getByText('Present'))
  expect(saveChanges).toBeDisabled()
  expect(row?.className).not.toContain('border-brand/50')
  expect(screen.queryByText('Changed')).toBeNull()
})

test('Has no Excused button, and locks a trainee on approved leave (SCRUM-98)', async () => {
  await openPage()
  const alex = within(screen.getByRole('group', { name: 'Alex' }))
  expect(alex.getAllByRole('button').map((button) => button.textContent)).toEqual([
    'Present',
    'Late',
    'Absent',
  ])
  expect(screen.queryByRole('button', { name: /Excused/ })).toBeNull()
  // Bea has no buttons, only the locked pill
  expect(screen.queryByRole('group', { name: 'Bea' })).toBeNull()
  expect(screen.getByText('Excused, leave approved')).toBeInTheDocument()
  fireEvent.click(screen.getByText('Mark everyone present'))
  screen.getByText('1 present, 0 late, 0 absent, 1 excused')
})

test('Shows how late a trainee is while the time is typed', async () => {
  await openPage()
  fireEvent.click(within(screen.getByRole('group', { name: 'Alex' })).getByText('Late'))
  const time = screen.getByLabelText(/Arrival time/)
  for (const [value, text] of [
    ['10:30', '1h 30m late'],
    ['09:05', '5m late'],
    ['13:00', '4h late'],
  ]) {
    fireEvent.change(time, { target: { value } })
    expect(await screen.findByText(text)).toBeInTheDocument()
  }
  // On time or earlier: nothing to say
  fireEvent.change(time, { target: { value: '08:55' } })
  await waitFor(() => expect(screen.queryByText(/ late$/)).toBeNull())
})

test('Puts a refused mark on its own row, and keeps a mark saved before the leave', async () => {
  // Alex was marked Late at 10:15, then a request covering today was approved
  const saved = {
    ...day,
    dayId: 8,
    records: [
      { ...day.records[0], status: 'Late', arrivalTime: '10:15', approvedLeave: true },
      day.records[1],
      {
        traineeId: 12,
        fullName: 'Cara',
        status: 'Excused',
        arrivalTime: null,
        approvedLeave: false,
      },
    ],
  }
  const put = vi.spyOn(api, 'put').mockRejectedValue(
    new ApiError(400, 'Excused comes only from an approved absence request.', [
      {
        field: 'records.2.status',
        message: 'Excused comes only from an approved absence request.',
      },
    ]),
  )
  await openPage(saved)
  // Alex is locked with his saved mark; Cara's old Excused has no approved request behind it
  expect(
    screen.getByText('Late at 10:15, marked before the leave was approved'),
  ).toBeInTheDocument()
  expect(
    screen.getByText('Excused needs an approved absence request. Pick Present, Late or Absent.'),
  ).toBeInTheDocument()
  fireEvent.click(screen.getByText('Remote'))
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  // The banner says it, and Cara's row says it too
  await waitFor(() => expect(put).toHaveBeenCalled())
  const alerts = await screen.findAllByRole('alert')
  expect(alerts.map((alert) => alert.textContent)).toEqual([
    'Excused comes only from an approved absence request.',
    'Excused comes only from an approved absence request.',
  ])
  const cara = screen.getByRole('group', { name: 'Cara' }).closest('li')!
  expect(within(cara).getByRole('alert')).toHaveTextContent(
    'Excused comes only from an approved absence request.',
  )
  // Picking a mark clears the row error
  fireEvent.click(within(screen.getByRole('group', { name: 'Cara' })).getByText('Absent'))
  await waitFor(() => expect(within(cara).queryByRole('alert')).toBeNull())
})

test('on a holiday it shows a calm notice and no sheet (SCRUM-99)', async () => {
  resetMockHolidays([{ date: todayInBeirut(), name: 'Christmas' }])
  renderApp('/attendance', 3)
  const notice = await screen.findByText(
    "Today is a holiday: Christmas. There's no attendance to take.",
  )
  expect(notice).toHaveAttribute('role', 'status')
  expect(screen.queryByText('Save attendance')).not.toBeInTheDocument()
  expect(screen.queryByText('Mark everyone present')).not.toBeInTheDocument()
})

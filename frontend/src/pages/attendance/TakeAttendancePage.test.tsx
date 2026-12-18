// Attendance page: prove the draft, time rule and same-day correction flow.
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { api, ApiError } from '../../api/client'
import { AuthContext } from '../../auth/AuthContext'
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
    { traineeId: 10, fullName: 'Alex', status: null, arrivalTime: null },
    { traineeId: 11, fullName: 'Bea', status: 'Excused', arrivalTime: null },
  ],
}
async function openPage() {
  const user = {
    userId: 3,
    fullName: 'Rim Al Mahmoud',
    email: 'rim@example.test',
    role: 'Trainer' as const,
    isLead: true,
  }
  vi.spyOn(api, 'get')
    .mockResolvedValueOnce({ data: [{ cohortId: 4, cohortNumber: 4, today: day.date }] })
    .mockResolvedValueOnce({ data: day })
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
  expect(save.hasAttribute('disabled')).toBe(true)
  fireEvent.change(screen.getByLabelText(/Arrival time/), { target: { value: '09:15' } })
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
  fireEvent.click(alex.getByText('Absent'))
  expect(screen.queryByLabelText(/Arrival time/)).toBeNull()
  fireEvent.click(screen.getByText('Save changes'))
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

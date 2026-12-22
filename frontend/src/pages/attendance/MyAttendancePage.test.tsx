// Trainees submit only their own dates and reason, then see the refreshed list.
import { render, screen, fireEvent } from '@testing-library/react'
import { test, expect, vi, afterEach } from 'vitest'
import { api } from '../../api/client'
import { absenceDates } from './absenceDates'
import MyAttendancePage from './MyAttendancePage'
afterEach(() => {
  vi.restoreAllMocks()
})
test('Beirut date crosses midnight before UTC', () => {
  expect(absenceDates(new Date('2026-12-21T23:30:00Z'))).toEqual({
    today: '2026-12-22',
    earliest: '2026-12-15',
  })
})
test('Request a range, validate reason and refresh history', async () => {
  const row = { startDate: '2035-03-01', endDate: '2035-03-02', reason: 'Medical appointment' }
  vi.spyOn(api, 'get')
    .mockResolvedValueOnce({ data: [] })
    .mockResolvedValue({ data: [{ ...row, id: 1, status: 'Pending' }] })
  const post = vi.spyOn(api, 'post').mockResolvedValue({})
  render(<MyAttendancePage />)
  await screen.findByText(/no absence requests/)
  fireEvent.click(screen.getByText('Request an absence'))
  fireEvent.change(screen.getByLabelText('Start date'), { target: { value: row.startDate } })
  fireEvent.change(screen.getByLabelText('End date'), { target: { value: row.endDate } })
  const field = screen.getByLabelText('Reason')
  fireEvent.change(field, { target: { value: 'short' } })
  fireEvent.click(screen.getByText('Send request'))
  expect(post).not.toHaveBeenCalled()
  fireEvent.change(field, { target: { value: row.reason } })
  fireEvent.click(screen.getByText('Send request'))
  expect(await screen.findByText('Pending')).toBeTruthy()
  expect(post).toHaveBeenCalledWith('/me/absence-requests', row)
})

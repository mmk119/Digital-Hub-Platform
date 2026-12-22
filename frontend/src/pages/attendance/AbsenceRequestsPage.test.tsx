// Review controls and counts across all three inbox states.
import { render, screen, fireEvent } from '@testing-library/react'
import { test, expect, vi, afterEach } from 'vitest'
import { api, ApiError } from '../../api/client'
import AbsenceRequestsPage from './AbsenceRequestsPage'
const row = {
  id: 37,
  fullName: 'Jeneen Abou Laila',
  cohortId: 4,
  cohortNumber: 4,
  startDate: '2026-12-22',
  endDate: '2026-12-23',
  reason: 'Medical appointment',
  status: 'Pending',
}
afterEach(() => {
  vi.restoreAllMocks()
})
async function open() {
  render(<AbsenceRequestsPage />)
  fireEvent.click(await screen.findByText(row.fullName))
}
test.each(['Approved', 'Rejected'])('Review once and reload %s counts', async (status) => {
  vi.spyOn(api, 'get')
    .mockResolvedValueOnce({ data: [row] })
    .mockResolvedValue({ data: [{ ...row, status }] })
  const patch = vi.spyOn(api, 'patch').mockResolvedValue({})
  await open()
  fireEvent.click(screen.getByText(status === 'Approved' ? 'Approve request' : 'Reject request'))
  expect(await screen.findByText('No pending requests.')).toBeTruthy()
  expect(patch).toHaveBeenCalledWith('/absence-requests/37', { status })
  fireEvent.click(screen.getByRole('button', { name: status + ' 1' }))
  fireEvent.click(screen.getByText(row.fullName))
  expect(screen.queryByText('Approve request')).toBeNull()
})
test('A concurrent decision refreshes stale results', async () => {
  vi.spyOn(api, 'get')
    .mockResolvedValueOnce({ data: [row] })
    .mockResolvedValue({ data: [] })
  vi.spyOn(api, 'patch').mockRejectedValue(new ApiError(409, 'Already answered'))
  await open()
  fireEvent.click(screen.getByText('Approve request'))
  expect(await screen.findByText('No pending requests.')).toBeTruthy()
  expect(screen.getByText(/Another reviewer/)).toBeTruthy()
})

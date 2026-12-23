import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { api } from '../../api/client'
import { AuthContext } from '../../auth/AuthContext'
import AbsenceRequestsPage from './AbsenceRequestsPage'
import type { AbsenceRequest } from './absenceTypes'

afterEach(() => {
  vi.restoreAllMocks()
})

const pending: AbsenceRequest = {
  id: 1,
  traineeId: 12,
  fullName: 'Jeneen Abou Laila',
  cohortId: 4,
  cohortNumber: 4,
  startDate: '2026-12-22',
  endDate: '2026-12-23',
  reason: 'I have a medical appointment.',
  status: 'Pending',
  reviewedBy: null,
  reviewedByName: null,
  reviewedAt: null,
  createdAt: '2026-12-21T10:00:00Z',
}

const approved: AbsenceRequest = {
  ...pending,
  id: 2,
  traineeId: 14,
  fullName: 'Sara Mansour',
  status: 'Approved',
  reviewedBy: 3,
  reviewedByName: 'Rim Al Mahmoud',
  reviewedAt: '2026-12-22T10:00:00Z',
}

const rejected: AbsenceRequest = {
  ...pending,
  id: 3,
  traineeId: 15,
  fullName: 'Lina Haddad',
  cohortId: 5,
  cohortNumber: 5,
  status: 'Rejected',
  reviewedBy: 3,
  reviewedByName: 'Rim Al Mahmoud',
  reviewedAt: '2026-12-22T11:00:00Z',
}

function openPage(requests: AbsenceRequest[] = [pending, approved, rejected]) {
  const user = {
    userId: 3,
    fullName: 'Rim Al Mahmoud',
    role: 'Trainer' as const,
    email: 'rim@example.test',
    isLead: true,
  }

  const get = vi.spyOn(api, 'get').mockResolvedValue({
    data: requests,
  })

  render(
    <AuthContext.Provider value={{ user, signIn: vi.fn(), signOut: vi.fn() }}>
      <AbsenceRequestsPage />
    </AuthContext.Provider>,
  )

  return get
}

test('shows pending requests and status counts', async () => {
  openPage()

  expect(await screen.findByText('Jeneen Abou Laila')).toBeTruthy()
  expect(screen.getByText('Pending (1)')).toBeTruthy()
  expect(screen.getByText('Approved (1)')).toBeTruthy()
  expect(screen.getByText('Rejected (1)')).toBeTruthy()

  expect(screen.queryByText('Sara Mansour')).toBeNull()
})

test('switches between approved and rejected requests', async () => {
  openPage()

  await screen.findByText('Jeneen Abou Laila')

  fireEvent.click(screen.getByText('Approved (1)'))

  expect(screen.getByText('Sara Mansour')).toBeTruthy()

  fireEvent.click(screen.getByText('Rejected (1)'))

  expect(screen.getByText('Lina Haddad')).toBeTruthy()
  expect(screen.queryByText('Sara Mansour')).toBeNull()
})

test('filters requests by trainee name', async () => {
  openPage()

  await screen.findByText('Jeneen Abou Laila')

  fireEvent.change(screen.getByLabelText('Search'), {
    target: { value: 'unknown' },
  })

  expect(screen.getByText('No absence requests found.')).toBeTruthy()

  fireEvent.change(screen.getByLabelText('Search'), {
    target: { value: 'jeneen' },
  })

  expect(screen.getByText('Jeneen Abou Laila')).toBeTruthy()
})

test('filters requests by cohort', async () => {
  openPage()

  await screen.findByText('Jeneen Abou Laila')

  fireEvent.change(screen.getByRole('combobox'), {
    target: { value: '5' },
  })

  expect(screen.getByText('Pending (0)')).toBeTruthy()
  expect(screen.getByText('Rejected (1)')).toBeTruthy()
  expect(screen.queryByText('Jeneen Abou Laila')).toBeNull()
})

test('opens a pending request and shows review actions', async () => {
  openPage()

  fireEvent.click(await screen.findByText('Jeneen Abou Laila'))

  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(screen.getByText('Approve request')).toBeTruthy()
  expect(screen.getByText('Reject request')).toBeTruthy()
  expect(screen.queryByText('Reviewed by')).toBeNull()
})

test('does not show review actions for approved requests', async () => {
  openPage()

  await screen.findByText('Jeneen Abou Laila')

  fireEvent.click(screen.getByText('Approved (1)'))
  fireEvent.click(screen.getByText('Sara Mansour'))

  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(screen.queryByText('Approve request')).toBeNull()
  expect(screen.queryByText('Reject request')).toBeNull()
})

test('approves a pending request and refreshes the list', async () => {
  const get = openPage([pending])

  const updated: AbsenceRequest = {
    ...pending,
    status: 'Approved',
    reviewedBy: 3,
    reviewedByName: 'Rim Al Mahmoud',
    reviewedAt: '2026-12-22T10:00:00Z',
  }

  const patch = vi.spyOn(api, 'patch').mockResolvedValue({
    data: updated,
  })

  fireEvent.click(await screen.findByText('Jeneen Abou Laila'))

  get.mockResolvedValue({ data: [updated] })

  fireEvent.click(screen.getByText('Approve request'))

  await waitFor(() => {
    expect(patch).toHaveBeenCalledWith('/absence-requests/1', {
      status: 'Approved',
    })
  })

  expect(await screen.findByText('Pending (0)')).toBeTruthy()
  expect(screen.getByText('Approved (1)')).toBeTruthy()
})

test('rejects a pending request and refreshes the list', async () => {
  const get = openPage([pending])

  const updated: AbsenceRequest = {
    ...pending,
    status: 'Rejected',
    reviewedBy: 3,
    reviewedByName: 'Rim Al Mahmoud',
    reviewedAt: '2026-12-22T10:00:00Z',
  }

  const patch = vi.spyOn(api, 'patch').mockResolvedValue({
    data: updated,
  })

  fireEvent.click(await screen.findByText('Jeneen Abou Laila'))

  get.mockResolvedValue({ data: [updated] })

  fireEvent.click(screen.getByText('Reject request'))

  await waitFor(() => {
    expect(patch).toHaveBeenCalledWith('/absence-requests/1', {
      status: 'Rejected',
    })
  })

  expect(await screen.findByText('Rejected (1)')).toBeTruthy()
  expect(screen.getByText('Pending (0)')).toBeTruthy()
})

test('shows an empty state when no requests exist', async () => {
  openPage([])

  expect(await screen.findByText('No absence requests found.')).toBeTruthy()
})

test('shows the reviewer name for approved requests', async () => {
  openPage()

  await screen.findByText('Jeneen Abou Laila')

  fireEvent.click(screen.getByText('Approved (1)'))
  fireEvent.click(screen.getByText('Sara Mansour'))

  expect(screen.getByText('Reviewed by')).toBeTruthy()
  expect(screen.getByText('Rim Al Mahmoud')).toBeTruthy()
})

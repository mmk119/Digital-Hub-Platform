import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { api, ApiError } from '../../api/client'
import { AuthContext } from '../../auth/AuthContext'
import AbsenceRequestsPage from './AbsenceRequestsPage'
import type { AbsenceRequest } from './absenceTypes'
import { formatSentTime } from './absenceDates'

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
  createdAt: '2026-12-21 08:05:00',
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

function openPage(
  requests: AbsenceRequest[] = [pending, approved, rejected],
  loadError?: ApiError,
) {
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

  if (loadError) {
    get.mockRejectedValueOnce(loadError)
  }

  render(
    <AuthContext.Provider value={{ user, signIn: vi.fn(), signOut: vi.fn() }}>
      <AbsenceRequestsPage />
    </AuthContext.Provider>,
  )

  return get
}

// The shared Table renders desktop rows and phone cards.
async function openRequest(name: string) {
  const table = await screen.findByRole('table', {
    name: 'Absence requests',
  })

  fireEvent.click(within(table).getByRole('button', { name }))

  return screen.findByRole('dialog')
}

test('shows pending requests and status counts', async () => {
  openPage()

  const table = await screen.findByRole('table', {
    name: 'Absence requests',
  })

  expect(within(table).getByText('Jeneen Abou Laila')).toBeTruthy()
  expect(screen.getByText('Pending (1)')).toBeTruthy()
  expect(screen.getByText('Approved (1)')).toBeTruthy()
  expect(screen.getByText('Rejected (1)')).toBeTruthy()
  expect(screen.queryByText('Sara Mansour')).toBeNull()
})

test('switches between approved and rejected requests', async () => {
  openPage()

  await screen.findByText('Approved (1)')

  fireEvent.click(screen.getByText('Approved (1)'))

  expect(screen.getAllByText('Sara Mansour').length).toBeGreaterThan(0)

  fireEvent.click(screen.getByText('Rejected (1)'))

  expect(screen.getAllByText('Lina Haddad').length).toBeGreaterThan(0)
  expect(screen.queryByText('Sara Mansour')).toBeNull()
})

test('filters requests by trainee name', async () => {
  openPage()

  await screen.findByText('Pending (1)')

  fireEvent.change(screen.getByLabelText('Search'), {
    target: { value: 'unknown' },
  })

  expect(screen.getByText('No absence requests found.')).toBeTruthy()
  expect(screen.getByText('Try another status or filter.')).toBeTruthy()

  fireEvent.change(screen.getByLabelText('Search'), {
    target: { value: 'jeneen' },
  })

  expect(screen.getAllByText('Jeneen Abou Laila').length).toBeGreaterThan(0)
})

test('filters requests by cohort', async () => {
  openPage()

  await screen.findByText('Pending (1)')

  fireEvent.change(screen.getByRole('combobox'), {
    target: { value: '5' },
  })

  expect(screen.getByText('Pending (0)')).toBeTruthy()
  expect(screen.getByText('Rejected (1)')).toBeTruthy()
  expect(screen.queryByText('Jeneen Abou Laila')).toBeNull()
})

test('opens a pending request and shows review actions', async () => {
  openPage()

  const panel = await openRequest('Jeneen Abou Laila')

  expect(within(panel).getByText('Approve request')).toBeTruthy()
  expect(within(panel).getByText('Reject request')).toBeTruthy()
  expect(within(panel).queryByText('Reviewed by')).toBeNull()
})

test('does not show review actions for approved requests', async () => {
  openPage()

  fireEvent.click(await screen.findByText('Approved (1)'))

  const panel = await openRequest('Sara Mansour')

  expect(within(panel).queryByText('Approve request')).toBeNull()
  expect(within(panel).queryByText('Reject request')).toBeNull()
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

  await openRequest('Jeneen Abou Laila')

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

  await openRequest('Jeneen Abou Laila')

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

  expect(screen.getByText('No absence requests have been submitted yet.')).toBeTruthy()

  expect(screen.queryByText('Try another status or filter.')).toBeNull()
})

test('shows the reviewer name for approved requests', async () => {
  openPage()

  fireEvent.click(await screen.findByText('Approved (1)'))

  const panel = await openRequest('Sara Mansour')

  expect(within(panel).getByText('Reviewed by')).toBeTruthy()
  expect(within(panel).getByText('Rim Al Mahmoud')).toBeTruthy()
})

// Review feedback: retry after a loading error.
test('shows a load error and retries successfully', async () => {
  const get = openPage([pending], new ApiError(500, 'Unable to load absence requests.'))

  const alert = await screen.findByRole('alert')

  expect(alert.textContent).toContain('Unable to load absence requests.')

  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

  expect(await screen.findByText('Pending (1)')).toBeTruthy()
  expect(get).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('alert')).toBeNull()
})

// Review feedback: another staff member already reviewed the request.
test('hides review actions and shows a message after a 409', async () => {
  openPage([pending])

  vi.spyOn(api, 'patch').mockRejectedValue(
    new ApiError(409, 'This request has already been reviewed.'),
  )

  const panel = await openRequest('Jeneen Abou Laila')

  fireEvent.click(within(panel).getByText('Approve request'))

  const alert = await within(panel).findByRole('alert')

  expect(alert.textContent).toContain('This request has already been reviewed.')

  expect(within(panel).queryByText('Approve request')).toBeNull()
  expect(within(panel).queryByText('Reject request')).toBeNull()
})

// Review feedback: a server error should allow another attempt.
test('shows a server error and allows retry after a 500', async () => {
  openPage([pending])

  const patch = vi
    .spyOn(api, 'patch')
    .mockRejectedValue(new ApiError(500, 'Unable to review the request.'))

  const panel = await openRequest('Jeneen Abou Laila')

  fireEvent.click(within(panel).getByText('Approve request'))

  const alert = await within(panel).findByRole('alert')

  expect(alert.textContent).toContain('Unable to review the request.')

  const approve = within(panel).getByRole('button', {
    name: 'Approve request',
  })

  expect(approve.hasAttribute('disabled')).toBe(false)
  expect(within(panel).getByText('Reject request')).toBeTruthy()

  fireEvent.click(approve)

  await waitFor(() => {
    expect(patch).toHaveBeenCalledTimes(2)
  })
})

test('keeps the total pending count when filtering', async () => {
  openPage()

  await screen.findByText('1 waiting for an answer')

  fireEvent.change(screen.getByLabelText('Search'), {
    target: { value: 'unknown' },
  })

  expect(screen.getByText('1 waiting for an answer')).toBeTruthy()
  expect(screen.getByText('Pending (0)')).toBeTruthy()
})

test('shows No cohort when cohort information is missing', async () => {
  openPage([
    {
      ...pending,
      cohortId: null,
      cohortNumber: null,
    },
  ])

  const panel = await openRequest('Jeneen Abou Laila')

  expect(within(panel).getByText('No cohort')).toBeTruthy()
})

test('formats absence dates in the details panel', async () => {
  openPage([pending])

  const panel = await openRequest('Jeneen Abou Laila')

  expect(within(panel).getByText('Dec 22 to Dec 23')).toBeTruthy()
})

test('preserves Beirut wall clock time without an offset', () => {
  const sent = formatSentTime('2026-12-23 08:05:00')

  expect(sent).toContain('8:05 AM')
})

test('renders absence requests as phone cards', async () => {
  openPage([pending])

  const cards = await screen.findByRole('list', {
    name: 'Absence requests',
  })

  expect(within(cards).getByText('Jeneen Abou Laila')).toBeTruthy()
  expect(within(cards).getByText('Pending')).toBeTruthy()

  fireEvent.click(
    within(cards).getByRole('button', {
      name: 'Jeneen Abou Laila',
    }),
  )

  expect(await screen.findByRole('dialog')).toBeTruthy()
})

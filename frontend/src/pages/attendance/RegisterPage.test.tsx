// Register page: verify filters, remote days and the configured threshold.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { api } from '../../api/client'
import { AuthContext } from '../../auth/AuthContext'
import RegisterPage from './RegisterPage'

afterEach(() => {
  vi.restoreAllMocks()
})
function openRegister() {
  const user = {
    userId: 3,
    fullName: 'Rim Al Mahmoud',
    role: 'Trainer' as const,
    email: 'rim@example.test',
    isLead: true,
  }
  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValueOnce({
      data: [
        { cohortId: 5, cohortNumber: 5, status: 'Upcoming' },
        { cohortId: 4, cohortNumber: 4, status: 'InTraining' },
      ],
    })
    .mockResolvedValueOnce({
      data: {
        days: [{ date: '2026-12-02', mode: 'Remote' }],
        minRate: 75,
        trainees: [
          {
            traineeId: 24,
            fullName: 'Bilal Odeh',
            marks: { '2026-12-02': 'Late' },
            arrivals: { '2026-12-02': '10:30' },
            rate: 40,
          },
          { traineeId: 12, fullName: 'Jeneen', marks: {}, rate: 75 },
          { traineeId: 14, fullName: 'Sam', marks: {}, rate: null },
        ],
      },
    })
    .mockResolvedValue({ data: { days: [], trainees: [], minRate: 75 } })
  render(
    <AuthContext.Provider value={{ user, signIn: vi.fn(), signOut: vi.fn() }}>
      <RegisterPage />
    </AuthContext.Provider>,
  )
  return get
}
test('shows remote days, marks and only flags rates strictly below the API minimum', async () => {
  openRegister()
  const row = await screen.findByRole('row', { name: /Bilal Odeh/ })
  // A Late mark says when and how late (SCRUM-98)
  expect(within(row).getByTitle('Late, 10:30 (1h 30m)').textContent).toContain('L')
  expect(screen.getByTitle('2026-12-02 · Remote').className).toContain('bg-accent-tint')
  expect(screen.getByText('No days').className).not.toContain('text-danger')
  expect(screen.getByText('40%').className).toContain('text-danger')
  expect(screen.getByText('75%').className).not.toContain('text-danger')
  expect(screen.getByText('1 below 75%')).toBeTruthy()
  // The rule, the same one the API uses everywhere
  expect(
    screen.getByText('Rate = (Present + Late) ÷ days recorded, excused days left out'),
  ).toBeTruthy()
})
test('changing month or cohort requests the selected register and removes previous results', async () => {
  const get = openRegister()
  await screen.findByText('Bilal Odeh')
  fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2001-01' } })
  await screen.findByText('No attendance recorded this month.')
  expect(screen.queryByText('Bilal Odeh')).toBeNull()
  expect(get).toHaveBeenLastCalledWith(
    '/cohorts/4/register',
    expect.objectContaining({ query: { month: '2001-01' } }),
  )
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '5' } })
  await screen.findByText('No attendance recorded this month.')
  expect(get).toHaveBeenLastCalledWith(
    '/cohorts/5/register',
    expect.objectContaining({ query: { month: '2001-01' } }),
  )
})
test('exports the cohort and month on screen, and waits for a full month', async () => {
  openRegister()
  await screen.findByText('Bilal Odeh')
  const download = vi
    .spyOn(api, 'download')
    .mockResolvedValue({ blob: new Blob(['xlsx']), fileName: 'Cohort-4-attendance-2026-12.xlsx' })
  URL.createObjectURL = vi.fn(() => 'blob:file')
  URL.revokeObjectURL = vi.fn()
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

  fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2026-12' } })
  fireEvent.click(screen.getByRole('button', { name: 'Export to Excel' }))

  await waitFor(() => expect(click).toHaveBeenCalledOnce())
  expect(download).toHaveBeenCalledWith('/cohorts/4/register/export', 'attendance-2026-12.xlsx', {
    query: { month: '2026-12' },
  })
  expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe(
    'Cohort-4-attendance-2026-12.xlsx',
  )

  // A half typed month can't make a file
  fireEvent.change(screen.getByLabelText('Month'), { target: { value: '' } })
  expect(screen.getByRole('button', { name: 'Export to Excel' })).toBeDisabled()
})

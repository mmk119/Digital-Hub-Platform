import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'
import type { TraineeProfile } from './types'

const DIRECTOR = 1
const ADMIN = 2
const TRAINER = 4

// Fadi's profile from the API: under the 75% minimum the API sent
const fadi = (changes: Partial<TraineeProfile> = {}): TraineeProfile => ({
  userId: 30,
  fullName: 'Fadi Issa',
  email: 'fadi.issa@digitalhub.test',
  phone: null,
  githubUrl: 'javascript:alert(1)',
  linkedinUrl: null,
  portfolioUrl: null,
  bio: null,
  skills: null,
  cvFileName: null,
  placementStatus: 'InInternship',
  attendanceRate: 72.5,
  absenceRate: 27.5,
  belowMinimum: true,
  minRate: 75,
  matchingStatus: 'Working',
  company: 'Olive Cloud',
  enrollmentHistory: [
    {
      enrollmentId: 9,
      cohortId: 3,
      cohortNumber: 3,
      joinedAt: '2026-05-18',
      leftAt: '2026-09-18',
      status: 'Graduated',
      attendanceRate: 72.5,
      absenceRate: 27.5,
      belowMinimum: true,
    },
  ],
  ...changes,
})

describe('trainee profile status change', () => {
  it('marks a trainee as graduated after saying it closes the enrollment', async () => {
    const user = userEvent.setup()
    renderApp('/trainees/12', DIRECTOR)

    await user.click(await screen.findByRole('button', { name: 'Change status' }))
    const panel = await screen.findByRole('dialog', { name: 'Change enrollment status' })

    // Nothing is chosen at first, so saving asks for a status
    await user.click(within(panel).getByRole('button', { name: 'Change status' }))
    expect(within(panel).getByRole('alert')).toHaveTextContent('Choose the new status.')

    const select = within(panel).getByLabelText('New status')
    expect(within(select).queryByRole('option', { name: 'In training' })).not.toBeInTheDocument()
    await user.selectOptions(select, 'Graduated')
    expect(select).toHaveAccessibleDescription(
      'Finished the program. This closes their enrollment today.',
    )
    expect(within(panel).getByText("This can't be changed back from here.")).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Mark as graduated' }))

    expect(
      await screen.findByText("Jeneen Abou Laila's status in Cohort 4 is now graduated."),
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // The enrollment is closed now, so there is nothing left to change
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Change status' })).not.toBeInTheDocument(),
    )
    expect(screen.getAllByText('Graduated').length).toBeGreaterThan(0)
  })

  it("doesn't carry the saved message to another trainee's profile", async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/trainees/12', DIRECTOR)

    await user.click(await screen.findByRole('button', { name: 'Change status' }))
    const panel = await screen.findByRole('dialog', { name: 'Change enrollment status' })
    await user.selectOptions(within(panel).getByLabelText('New status'), 'Enrolled')
    await user.click(within(panel).getByRole('button', { name: 'Mark as enrolled' }))
    expect(await screen.findByText(/is now enrolled/)).toBeInTheDocument()

    await act(() => router.navigate('/trainees/10'))
    expect(await screen.findByRole('heading', { name: 'Mohammad Kassem' })).toBeInTheDocument()
    expect(screen.queryByText(/is now enrolled/)).not.toBeInTheDocument()
  })

  it('shows the error from the server and keeps the panel open', async () => {
    server.use(
      http.patch('*/api/trainees/:id/enrollment', () =>
        HttpResponse.json({ error: 'Active enrollment not found.' }, { status: 404 }),
      ),
    )
    const user = userEvent.setup()
    renderApp('/trainees/10', ADMIN)

    await user.click(await screen.findByRole('button', { name: 'Change status' }))
    const panel = await screen.findByRole('dialog', { name: 'Change enrollment status' })
    await user.selectOptions(within(panel).getByLabelText('New status'), 'Dropped')
    await user.click(within(panel).getByRole('button', { name: 'Mark as dropped' }))

    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      'Active enrollment not found.',
    )
  })

  it('lets a trainer read the profile without changing the status', async () => {
    renderApp('/trainees/12', TRAINER)
    expect(await screen.findByRole('heading', { name: 'Jeneen Abou Laila' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Change status' })).not.toBeInTheDocument()
  })
})

describe('trainee profile summary', () => {
  it('shows both rates, the matching status, the work and the GitHub link at the top', async () => {
    renderApp('/trainees/10', TRAINER)
    const summary = await screen.findByRole('region', { name: 'Summary' })
    const value = (label: string) =>
      within(summary).getByText(label).closest('div')!.querySelector('dd')!
    expect(value('Attendance')).toHaveTextContent('95%')
    expect(value('Absence')).toHaveTextContent('5%')
    expect(value('Matching')).toHaveTextContent('Never sent')
    expect(value('Work')).toHaveTextContent('Not placed yet')
    expect(within(summary).getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/mmk119',
    )
  })

  it('names the company, flags a low rate, and never links a GitHub address that is not GitHub', async () => {
    server.use(
      http.get('*/api/trainees/:id', () =>
        HttpResponse.json({
          data: fadi(),
        }),
      ),
    )
    renderApp('/trainees/30', DIRECTOR)
    const summary = await screen.findByRole('region', { name: 'Summary' })
    expect(within(summary).getByText('72.5%').closest('span')).toHaveClass('text-danger')
    // The minimum the API sent, not a fixed 80
    expect(within(summary).getByText(/under the 75% minimum/)).toBeInTheDocument()
    // The attendance card below uses the same minimum
    expect(screen.getByText('Below 75%')).toBeInTheDocument()
    expect(within(summary).getByText('Works at Olive Cloud')).toBeInTheDocument()
    expect(within(summary).getByText('Working')).toBeInTheDocument()
    expect(within(summary).queryByRole('link', { name: 'GitHub' })).not.toBeInTheDocument()
    expect(within(summary).getByText('No links yet')).toBeInTheDocument()
  })
  it('flags the attendance card with the API minimum, not a fixed 80', async () => {
    // 78% is under 80 but over the 75% minimum, so nothing is flagged
    server.use(
      http.get('*/api/trainees/:id', () =>
        HttpResponse.json({
          data: fadi({ attendanceRate: 78, absenceRate: 22, belowMinimum: false }),
        }),
      ),
    )
    renderApp('/trainees/30', DIRECTOR)
    expect(await screen.findByRole('region', { name: 'Summary' })).toBeInTheDocument()
    expect(screen.queryByText(/^Below/)).not.toBeInTheDocument()
    expect(screen.queryByText(/under the 75% minimum/)).not.toBeInTheDocument()
  })
})

describe('trainee profile links', () => {
  it('opens each saved link in a new tab and leaves a missing one out', async () => {
    server.use(
      http.get('*/api/trainees/:id', () =>
        HttpResponse.json({
          data: fadi({ githubUrl: null, portfolioUrl: 'https://fadi.example.com' }),
        }),
      ),
    )
    renderApp('/trainees/30', DIRECTOR)
    const summary = await screen.findByRole('region', { name: 'Summary' })
    const link = within(summary).getByRole('link', { name: 'Portfolio' })
    expect(link).toHaveAttribute('href', 'https://fadi.example.com')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noreferrer')
    expect(within(summary).queryByRole('link', { name: 'GitHub' })).not.toBeInTheDocument()
    expect(within(summary).queryByRole('link', { name: 'LinkedIn' })).not.toBeInTheDocument()
  })
})

import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'

const DIRECTOR = 1
const ADMIN = 2
const TRAINER = 4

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

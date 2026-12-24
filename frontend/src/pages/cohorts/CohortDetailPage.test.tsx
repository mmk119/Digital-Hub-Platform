import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { setMockTraineeRate } from '../../mocks/cohorts'
import { setMockMinRate } from '../../mocks/settings'
import { renderApp } from '../../test/renderApp'

const DIRECTOR = 1
const ADMIN = 2
const TRAINER = 4

async function rowsOf(name: string) {
  const table = await screen.findByRole('table', { name })
  return within(table).getAllByRole('row').slice(1)
}

describe('cohort detail page', () => {
  it('shows the trainees with links to their profiles and the attendance line', async () => {
    renderApp('/cohorts/4', DIRECTOR)

    expect(await screen.findByRole('heading', { name: 'Cohort 4' })).toBeInTheDocument()
    expect(screen.getByText('Oct 15, 2026 to Feb 12, 2027. Full stack cohort.')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Trainees/ })).toHaveAttribute('aria-selected', 'true')

    const rows = await rowsOf('Cohort 4 trainees')
    expect(rows).toHaveLength(3)
    const mohammad = rows.find((row) => row.textContent?.includes('Mohammad Kassem'))!
    expect(
      within(mohammad).getByRole('link', { name: "View Mohammad Kassem's profile" }),
    ).toHaveAttribute('href', '/trainees/10')
    expect(
      screen.getByText(
        'Average attendance is 89%. 1 trainee is below the 80% minimum: Bilal Odeh at 40%.',
      ),
    ).toBeInTheDocument()
  })

  it('flags trainees with the minimum from Settings, not a fixed 80', async () => {
    setMockMinRate(92)
    renderApp('/cohorts/4', DIRECTOR)

    const rows = await rowsOf('Cohort 4 trainees')
    const jeneen = rows.find((row) => row.textContent?.includes('Jeneen Abou Laila'))!
    const mohammad = rows.find((row) => row.textContent?.includes('Mohammad Kassem'))!
    // 91% passes 80 but not 92
    expect(within(jeneen).getByText('91%')).toHaveClass('text-danger')
    expect(within(mohammad).getByText('95%')).not.toHaveClass('text-danger')
    expect(
      screen.getByText(
        'Average attendance is 89%. 2 trainees are below the 92% minimum: Jeneen Abou Laila at 91%, Bilal Odeh at 40%.',
      ),
    ).toBeInTheDocument()
  })

  it('names a trainee with no rate instead of saying everyone meets the minimum', async () => {
    // Bilal has only excused days, so he has no rate
    setMockTraineeRate(4, 16, null)
    renderApp('/cohorts/4', DIRECTOR)

    expect(
      await screen.findByText(
        'Average attendance is 89%. Every trainee with a rate is at or above the 80% minimum. 1 trainee has no rate yet: Bilal Odeh.',
      ),
    ).toBeInTheDocument()
  })

  it('says who is below the minimum and who has no rate, together', async () => {
    setMockTraineeRate(4, 12, null)
    renderApp('/cohorts/4', DIRECTOR)

    expect(
      await screen.findByText(
        'Average attendance is 89%. 1 trainee is below the 80% minimum: Bilal Odeh at 40%. 1 trainee has no rate yet: Jeneen Abou Laila.',
      ),
    ).toBeInTheDocument()
  })

  it('switches to the staff tab with the arrow key', async () => {
    const user = userEvent.setup()
    renderApp('/cohorts/4', DIRECTOR)

    await user.click(await screen.findByRole('tab', { name: /Trainees/ }))
    await user.keyboard('{ArrowRight}')

    expect(screen.getByRole('tab', { name: /Staff/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('heading', { name: '3 staff members' })).toBeInTheDocument()
    const rows = await rowsOf('Cohort 4 staff')
    expect(within(rows[0]).getByText('Lead trainer')).toBeInTheDocument()
  })

  it('assigns a trainer, and says why the same person twice is refused', async () => {
    const user = userEvent.setup()
    renderApp('/cohorts/5', DIRECTOR)

    await user.click(await screen.findByRole('tab', { name: /Staff/ }))
    expect(await rowsOf('Cohort 5 staff')).toHaveLength(1)

    // Rim is already Lead on Full stack in Cohort 5
    await user.click(screen.getAllByRole('button', { name: 'Assign staff' })[0])
    let panel = await screen.findByRole('dialog', { name: 'Assign staff to Cohort 5' })
    await within(panel).findByRole('option', { name: 'Rim Al Mahmoud' })
    await user.selectOptions(within(panel).getByLabelText('Trainer'), 'Rim Al Mahmoud')
    await user.click(within(panel).getByRole('button', { name: 'Assign staff' }))
    expect(
      await within(panel).findByText('This person is already assigned to this cohort and track.'),
    ).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Cancel' }))

    await user.click(screen.getAllByRole('button', { name: 'Assign staff' })[0])
    panel = await screen.findByRole('dialog', { name: 'Assign staff to Cohort 5' })
    await within(panel).findByRole('option', { name: 'Mohammad Dawi' })
    await user.selectOptions(within(panel).getByLabelText('Trainer'), 'Mohammad Dawi')
    expect(within(panel).getByLabelText('Role in this cohort')).toHaveValue('Instructor')
    await user.click(within(panel).getByRole('button', { name: 'Assign staff' }))

    expect(
      await screen.findByText('Mohammad Dawi is now instructor for Full stack in Cohort 5.'),
    ).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: '2 staff members' })).toBeInTheDocument()
  })

  it('asks before removing a trainer', async () => {
    const user = userEvent.setup()
    renderApp('/cohorts/4', DIRECTOR)

    await user.click(await screen.findByRole('tab', { name: /Staff/ }))
    const rows = await rowsOf('Cohort 4 staff')
    await user.click(
      within(rows[1]).getByRole('button', { name: 'Remove Mohammad Dawi from Full stack' }),
    )

    const dialog = await screen.findByRole('alertdialog', {
      name: 'Remove Mohammad Dawi from Cohort 4?',
    })
    await user.click(within(dialog).getByRole('button', { name: 'Remove from cohort' }))

    expect(
      await screen.findByText('Mohammad Dawi is no longer on Full stack in Cohort 4.'),
    ).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: '2 staff members' })).toBeInTheDocument()
  })

  it('keeps the cohort and its staff read only for the admin', async () => {
    const user = userEvent.setup()
    renderApp('/cohorts/4', ADMIN)
    await screen.findByRole('heading', { name: 'Cohort 4' })
    await user.click(screen.getByRole('tab', { name: /Staff/ }))
    expect(screen.queryByRole('button', { name: 'Assign staff' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit cohort' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument()
  })

  it("shows not found for a cohort the trainer doesn't teach", async () => {
    renderApp('/cohorts/1', TRAINER)
    expect(await screen.findByText('Cohort not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to cohorts' })).toHaveAttribute(
      'href',
      '/cohorts',
    )
  })

  it('edits the cohort status', async () => {
    const user = userEvent.setup()
    renderApp('/cohorts/5', DIRECTOR)

    await user.click(await screen.findByRole('button', { name: 'Edit cohort' }))
    const panel = await screen.findByRole('region', { name: 'Edit Cohort 5' })
    await user.selectOptions(within(panel).getByLabelText('Status'), 'In training')
    await user.click(within(panel).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Changes saved.')).toBeInTheDocument()
    // The status pill (the trainee filter has an "In training" option too)
    expect(await screen.findByText('In training', { selector: 'span' })).toBeInTheDocument()
  })

  it('locks the track of a cohort that has trainees, and lets an empty cohort change it', async () => {
    const user = userEvent.setup()
    const { unmount } = renderApp('/cohorts/4', DIRECTOR)

    await user.click(await screen.findByRole('button', { name: 'Edit cohort' }))
    const four = await screen.findByRole('region', { name: 'Edit Cohort 4' })
    expect(within(four).getByLabelText('Track')).toBeDisabled()
    expect(within(four).getByLabelText('Track')).toHaveAccessibleDescription(
      "The track can't change once a cohort has trainees.",
    )
    unmount()

    renderApp('/cohorts/5', DIRECTOR)
    await user.click(await screen.findByRole('button', { name: 'Edit cohort' }))
    const five = await screen.findByRole('region', { name: 'Edit Cohort 5' })
    const track = within(five).getByLabelText('Track')
    expect(track).toBeEnabled()
    // The tracks load with the page
    await within(track).findByRole('option', { name: 'Mobile development' })
    await user.selectOptions(track, 'Mobile development')
    await user.click(within(five).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Changes saved.')).toBeInTheDocument()
    expect(await screen.findByText(/Mobile development cohort\./)).toBeInTheDocument()
  })

  it("starts the staff panel on the cohort's own track", async () => {
    const user = userEvent.setup()
    renderApp('/cohorts/5', DIRECTOR)

    await user.click(await screen.findByRole('button', { name: 'Assign staff' }))
    const panel = await screen.findByRole('dialog', { name: /Assign staff/ })
    expect(within(panel).getByLabelText('Track')).toHaveDisplayValue('Full stack')
    // Rim already leads Full stack here, so the role starts on instructor
    expect(within(panel).getByLabelText('Role in this cohort')).toHaveAccessibleDescription(
      "This track's lead trainer is Rim Al Mahmoud. Pick instructor or assistant.",
    )

    // English can have a lead too, but that lead is not the cohort's lead trainer
    await user.selectOptions(within(panel).getByLabelText('Track'), 'English')
    expect(within(panel).getByLabelText('Role in this cohort')).toHaveAccessibleDescription(
      'Each track has one lead trainer.',
    )
  })

  it('adds a trainee to an upcoming cohort, starting the joining date on its first day', async () => {
    const user = userEvent.setup()
    renderApp('/cohorts/5', DIRECTOR)

    expect(
      await screen.findByText('Add each accepted trainee with Add trainee.'),
    ).toBeInTheDocument()
    // A filter that would hide the new trainee is cleared after adding
    await user.selectOptions(screen.getByLabelText('Enrollment status'), 'In training')
    await user.click(screen.getByRole('button', { name: 'Add trainee' }))
    const panel = await screen.findByRole('region', { name: 'Add trainee to Cohort 5' })
    const date = within(panel).getByLabelText('Joining date')
    expect(date).toHaveValue('2027-03-15')
    expect(date).toHaveAttribute('min', '2027-03-15')
    expect(date).toHaveAttribute('max', '2027-07-16')
    expect(date).toHaveAccessibleDescription('Between Mar 15, 2027 and Jul 16, 2027.')

    await user.type(within(panel).getByLabelText('Full name'), 'Dana Fares')
    await user.type(within(panel).getByLabelText('Email'), 'dana.fares@example.com')
    await user.type(within(panel).getByLabelText('Temporary password'), 'Welcome2027')
    await user.click(within(panel).getByRole('button', { name: 'Add trainee' }))

    expect(
      await screen.findByText(
        'Dana Fares is in Cohort 5 and can sign in with the temporary password.',
      ),
    ).toBeInTheDocument()
    // Back on the cohort page, with the filter cleared
    expect(
      screen.queryByRole('region', { name: 'Add trainee to Cohort 5' }),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText('Enrollment status')).toHaveValue('')
    const rows = await rowsOf('Cohort 5 trainees')
    expect(rows).toHaveLength(1)
    expect(within(rows[0]).getByText('Dana Fares')).toBeInTheDocument()
    expect(within(rows[0]).getByText('Enrolled')).toBeInTheDocument()
  })

  it('says why a trainee is refused and keeps what was typed', async () => {
    const user = userEvent.setup()
    renderApp('/cohorts/4', DIRECTOR)

    await user.click(await screen.findByRole('button', { name: 'Add trainee' }))
    const panel = await screen.findByRole('region', { name: 'Add trainee to Cohort 4' })
    await user.type(within(panel).getByLabelText('Full name'), 'Bilal Odeh')
    await user.type(within(panel).getByLabelText('Email'), 'bilal.odeh@digitalhub.test')
    await user.type(within(panel).getByLabelText('Temporary password'), 'short')
    await user.click(within(panel).getByRole('button', { name: 'Add trainee' }))

    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      'Check the fields marked in red.',
    )
    expect(within(panel).getByLabelText('Temporary password')).toHaveAccessibleDescription(
      'Use at least 8 characters.',
    )

    await user.type(within(panel).getByLabelText('Temporary password'), 'enough1')
    await user.click(within(panel).getByRole('button', { name: 'Add trainee' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      'This trainee is already in an active cohort.',
    )
    expect(within(panel).getByLabelText('Email')).toHaveValue('bilal.odeh@digitalhub.test')
  })

  it('brings back a trainee who dropped out, under their old account', async () => {
    const user = userEvent.setup()
    renderApp('/cohorts/5', ADMIN)

    await user.click(await screen.findByRole('button', { name: 'Add trainee' }))
    const panel = await screen.findByRole('region', { name: 'Add trainee to Cohort 5' })
    await user.type(within(panel).getByLabelText('Full name'), 'Rami')
    await user.type(within(panel).getByLabelText('Email'), 'rami.saad@digitalhub.test')
    await user.type(within(panel).getByLabelText('Temporary password'), 'NotUsed123')
    await user.click(within(panel).getByRole('button', { name: 'Add trainee' }))

    expect(
      await screen.findByText(
        'Rami Saad is back in Cohort 5. They sign in with their old password.',
      ),
    ).toBeInTheDocument()
    expect(
      within((await rowsOf('Cohort 5 trainees'))[0]).getByText('Rami Saad'),
    ).toBeInTheDocument()
  })

  it('shows Add trainee to the director and the admin only, and never on a closed cohort', async () => {
    const { unmount } = renderApp('/cohorts/4', ADMIN)
    expect(await screen.findByRole('button', { name: 'Add trainee' })).toBeInTheDocument()
    unmount()

    const trainer = renderApp('/cohorts/4', TRAINER)
    await screen.findByRole('heading', { name: 'Cohort 4' })
    expect(screen.queryByRole('button', { name: 'Add trainee' })).not.toBeInTheDocument()
    trainer.unmount()

    const closed = renderApp('/cohorts/1', DIRECTOR)
    await screen.findByRole('heading', { name: 'Cohort 1' })
    expect(screen.queryByRole('button', { name: 'Add trainee' })).not.toBeInTheDocument()
    closed.unmount()

    // Typing the address gets the same answers (SCRUM-107)
    const byAddress = renderApp('/cohorts/1/trainees/new', DIRECTOR)
    expect(await screen.findByText('Cohort 1 is closed')).toBeInTheDocument()
    expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument()
    byAddress.unmount()

    renderApp('/cohorts/4/trainees/new', TRAINER)
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument()
  })

  it('opens the edit and add trainee pages by their address, with the way back', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/cohorts/5/edit', DIRECTOR)
    await screen.findByRole('region', { name: 'Edit Cohort 5' })
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    await user.click(within(crumbs).getByRole('link', { name: 'Cohort 5' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/cohorts/5'))

    await act(() => router.navigate('/cohorts/5/trainees/new'))
    await screen.findByRole('region', { name: 'Add trainee to Cohort 5' })
    await act(() => router.navigate('/cohorts/99/edit'))
    expect(await screen.findByText('Cohort not found')).toBeInTheDocument()
  })

  it('lets only the director edit a cohort, even by its address', async () => {
    renderApp('/cohorts/5/edit', ADMIN)
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument()
  })
})

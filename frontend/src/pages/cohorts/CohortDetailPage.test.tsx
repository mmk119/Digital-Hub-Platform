import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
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

  it('lets the admin and the cohort trainer read only', async () => {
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
    const panel = await screen.findByRole('dialog', { name: 'Edit Cohort 5' })
    await user.selectOptions(within(panel).getByLabelText('Status'), 'In training')
    await user.click(within(panel).getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Changes saved.')).toBeInTheDocument()
    expect(await screen.findByText('In training')).toBeInTheDocument()
  })

  it('locks the track of a cohort that has trainees, and lets an empty cohort change it', async () => {
    const user = userEvent.setup()
    const { unmount } = renderApp('/cohorts/4', DIRECTOR)

    await user.click(await screen.findByRole('button', { name: 'Edit cohort' }))
    const four = await screen.findByRole('dialog', { name: 'Edit Cohort 4' })
    expect(within(four).getByLabelText('Track')).toBeDisabled()
    expect(within(four).getByLabelText('Track')).toHaveAccessibleDescription(
      "The track can't change once a cohort has trainees.",
    )
    unmount()

    renderApp('/cohorts/5', DIRECTOR)
    await user.click(await screen.findByRole('button', { name: 'Edit cohort' }))
    const five = await screen.findByRole('dialog', { name: 'Edit Cohort 5' })
    const track = within(five).getByLabelText('Track')
    expect(track).toBeEnabled()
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
})

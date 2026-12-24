import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'

const DIRECTOR = 1
const ADMIN = 2
const TRAINER = 4

// The rows of the desktop table (the phone cards hold the same cohorts)
async function tableRows() {
  const table = await screen.findByRole('table', { name: 'Cohorts' })
  return within(table).getAllByRole('row').slice(1)
}

function rowOf(rows: HTMLElement[], name: string) {
  return rows.find((row) => row.textContent?.includes(name))!
}

describe('cohorts page', () => {
  it('lists the cohorts with the numbers the API worked out', async () => {
    renderApp('/cohorts', DIRECTOR)

    const rows = await tableRows()
    expect(rows).toHaveLength(3)
    expect(screen.getByText('3 cohorts, 1 in training now')).toBeInTheDocument()

    const four = rowOf(rows, 'Cohort 4')
    expect(within(four).getByText('Full stack')).toBeInTheDocument()
    expect(within(four).getByText('Oct 15, 2026 to Feb 12, 2027')).toBeInTheDocument()
    expect(within(four).getByText('In training')).toBeInTheDocument()
    expect(within(four).getByText('Rim Al Mahmoud')).toBeInTheDocument()
    expect(within(four).getByText('89%')).toBeInTheDocument()

    // An upcoming cohort has no trainees and no attendance yet
    const five = rowOf(rows, 'Cohort 5')
    expect(within(five).getByText('0')).toBeInTheDocument()
    expect(within(five).getByText('No data yet')).toBeInTheDocument()
    expect(within(five).getByRole('link', { name: 'Cohort 5' })).toHaveAttribute(
      'href',
      '/cohorts/5',
    )
  })

  it('filters by search and status', async () => {
    const user = userEvent.setup()
    renderApp('/cohorts', DIRECTOR)
    await tableRows()

    await user.type(screen.getByLabelText('Search'), '5')
    await waitFor(async () => expect(await tableRows()).toHaveLength(1))

    await user.clear(screen.getByLabelText('Search'))
    await user.selectOptions(screen.getByLabelText('Status'), 'Closed')
    await waitFor(async () => expect(await tableRows()).toHaveLength(1))
    expect(rowOf(await tableRows(), 'Cohort 1')).toBeDefined()
  })

  it('shows the date rule from the API, then creates a cohort and opens it', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/cohorts', DIRECTOR)
    await tableRows()

    await user.click(screen.getByRole('button', { name: 'Create cohort' }))
    // The form opens on its own page (SCRUM-107), with the next number filled in
    const panel = await screen.findByRole('region', { name: 'Create cohort' })
    expect(router.state.location.pathname).toBe('/cohorts/new')
    expect(within(panel).getByLabelText('Cohort number')).toHaveValue(6)

    await user.type(within(panel).getByLabelText('Start date'), '2027-08-02')
    await user.type(within(panel).getByLabelText('End date'), '2027-08-02')
    await user.click(within(panel).getByRole('button', { name: 'Create cohort' }))

    expect(await within(panel).findByText('Check the fields marked in red.')).toBeInTheDocument()
    expect(within(panel).getByLabelText('End date')).toHaveAccessibleDescription(
      'The end date must be after the start date.',
    )

    await user.clear(within(panel).getByLabelText('End date'))
    await user.type(within(panel).getByLabelText('End date'), '2027-11-26')
    await user.click(within(panel).getByRole('button', { name: 'Create cohort' }))

    expect(
      await screen.findByText('Cohort 6 is created. Assign its staff next.'),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/cohorts/6')
    expect(screen.getByText('No trainees yet')).toBeInTheDocument()
  })

  it('refuses a cohort number that is already used', async () => {
    const user = userEvent.setup()
    renderApp('/cohorts', DIRECTOR)
    await tableRows()

    await user.click(screen.getByRole('button', { name: 'Create cohort' }))
    const panel = await screen.findByRole('region', { name: 'Create cohort' })
    await user.clear(within(panel).getByLabelText('Cohort number'))
    await user.type(within(panel).getByLabelText('Cohort number'), '4')
    await user.type(within(panel).getByLabelText('Start date'), '2027-08-02')
    await user.type(within(panel).getByLabelText('End date'), '2027-11-26')
    await user.click(within(panel).getByRole('button', { name: 'Create cohort' }))

    expect(
      await within(panel).findByText('A cohort with this number already exists.'),
    ).toBeInTheDocument()
  })

  it('lets the admin read but not create', async () => {
    const view = renderApp('/cohorts', ADMIN)
    expect(await tableRows()).toHaveLength(3)
    expect(screen.queryByRole('button', { name: 'Create cohort' })).not.toBeInTheDocument()
    view.unmount()

    // Nor by typing the address
    renderApp('/cohorts/new', ADMIN)
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument()
  })

  it('shows a trainer only the cohorts they teach in', async () => {
    renderApp('/cohorts', TRAINER)
    const rows = await tableRows()
    expect(rows).toHaveLength(1)
    expect(rowOf(rows, 'Cohort 4')).toBeDefined()
  })

  it('filters by track, and only offers the tracks a cohort can have', async () => {
    const user = userEvent.setup()
    renderApp('/cohorts', DIRECTOR)
    await tableRows()

    const filter = screen.getByLabelText('Track')
    await waitFor(() =>
      expect(
        within(filter)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual(['All tracks', 'Full stack', 'Mobile development']),
    )

    await user.selectOptions(filter, 'Mobile development')
    expect(await screen.findByText('No cohorts match these filters')).toBeInTheDocument()

    await user.selectOptions(filter, 'Full stack')
    await waitFor(async () => expect(await tableRows()).toHaveLength(3))
  })

  it('creates a Mobile development cohort', async () => {
    const user = userEvent.setup()
    renderApp('/cohorts', DIRECTOR)
    await tableRows()

    await user.click(screen.getByRole('button', { name: 'Create cohort' }))
    const panel = await screen.findByRole('region', { name: 'Create cohort' })
    const track = within(panel).getByLabelText('Track')
    expect(track).toHaveDisplayValue('Full stack')
    await waitFor(() =>
      expect(
        within(track)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual(['Full stack', 'Mobile development']),
    )

    await user.selectOptions(track, 'Mobile development')
    await user.type(within(panel).getByLabelText('Start date'), '2027-08-02')
    await user.type(within(panel).getByLabelText('End date'), '2027-11-26')
    await user.click(within(panel).getByRole('button', { name: 'Create cohort' }))

    expect(await screen.findByText(/Mobile development cohort\./)).toBeInTheDocument()
  })
})

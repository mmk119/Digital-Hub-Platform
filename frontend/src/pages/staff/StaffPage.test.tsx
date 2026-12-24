import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'

const DIRECTOR = 1
const ADMIN = 2

// The rows of the desktop table (the phone cards hold the same people)
async function tableRows() {
  const table = await screen.findByRole('table', { name: 'Staff accounts' })
  return within(table).getAllByRole('row').slice(1)
}

describe('staff accounts page', () => {
  it('lists the staff with their role, cohorts and account', async () => {
    renderApp('/staff', DIRECTOR)

    const rows = await tableRows()
    expect(rows).toHaveLength(5)
    expect(screen.getByText('5 accounts, 5 active')).toBeInTheDocument()

    const rim = rows.find((row) => row.textContent?.includes('Rim Al Mahmoud'))!
    expect(within(rim).getByText('Lead trainer')).toBeInTheDocument()
    expect(
      within(rim).getByText('Cohort 5, Cohort 4, Cohort 3, Cohort 2, Cohort 1'),
    ).toBeInTheDocument()

    const mona = rows.find((row) => row.textContent?.includes('Mona Yehia'))!
    expect(within(mona).getByText('Employment officer')).toBeInTheDocument()
    expect(within(mona).getByText('All cohorts')).toBeInTheDocument()
  })

  it('filters by search and role', async () => {
    const user = userEvent.setup()
    renderApp('/staff', DIRECTOR)
    await tableRows()

    await user.type(screen.getByLabelText('Search'), 'dawi')
    await waitFor(async () => expect(await tableRows()).toHaveLength(1))

    await user.clear(screen.getByLabelText('Search'))
    await user.selectOptions(screen.getByLabelText('Role'), 'Admin')
    await waitFor(async () => expect(await tableRows()).toHaveLength(1))
    expect(screen.getAllByText('Razan Aata').length).toBeGreaterThan(0)
  })

  it('creates an account and shows it in the list', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/staff', DIRECTOR)
    await tableRows()

    await user.click(screen.getByRole('button', { name: 'Create staff account' }))
    // The form opens on its own page (SCRUM-107)
    const panel = await screen.findByRole('region', { name: 'Create staff account' })
    expect(router.state.location.pathname).toBe('/staff/new')
    await user.type(within(panel).getByLabelText('Full name'), 'Lara Mrad')
    await user.type(within(panel).getByLabelText('Email'), 'lara.mrad@digitalhub.test')
    await user.selectOptions(within(panel).getByLabelText('Role'), 'EmploymentOfficer')
    await user.type(within(panel).getByLabelText('Temporary password'), 'Welcome2026!')
    await user.click(within(panel).getByRole('button', { name: 'Create staff account' }))

    expect(
      await screen.findByText('Lara Mrad can now sign in with the temporary password.'),
    ).toHaveAttribute('role', 'status')
    expect(router.state.location.pathname).toBe('/staff')
    expect(screen.queryByRole('region', { name: 'Create staff account' })).toBeNull()
    await waitFor(async () => expect(await tableRows()).toHaveLength(6))
  })

  it('points to the field the server refused', async () => {
    const user = userEvent.setup()
    renderApp('/staff', DIRECTOR)
    await tableRows()

    server.use(
      http.post('*/api/staff', () =>
        HttpResponse.json(
          {
            error: 'Validation failed.',
            details: [{ field: 'temporaryPassword', message: 'Use at least 8 characters.' }],
          },
          { status: 400 },
        ),
      ),
    )
    await user.click(screen.getByRole('button', { name: 'Create staff account' }))
    const panel = await screen.findByRole('region', { name: 'Create staff account' })
    await user.click(within(panel).getByRole('button', { name: /^Create staff account$/ }))

    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      'Check the fields marked in red.',
    )
    const password = within(panel).getByLabelText('Temporary password')
    expect(password).toHaveAttribute('aria-invalid', 'true')
    expect(password).toHaveAccessibleDescription('Use at least 8 characters.')
  })

  it('shows the 409 when the email is already used', async () => {
    const user = userEvent.setup()
    renderApp('/staff', DIRECTOR)
    await tableRows()

    await user.click(screen.getByRole('button', { name: 'Create staff account' }))
    const panel = await screen.findByRole('region', { name: 'Create staff account' })
    await user.type(within(panel).getByLabelText('Full name'), 'Mona Again')
    await user.type(within(panel).getByLabelText('Email'), 'mona.yehia@digitalhub.test')
    await user.type(within(panel).getByLabelText('Temporary password'), 'Welcome2026!')
    await user.click(within(panel).getByRole('button', { name: 'Create staff account' }))

    expect(await within(panel).findByRole('alert')).toHaveTextContent('This email is already used.')
    expect(screen.getByRole('region', { name: 'Create staff account' })).toBeInTheDocument()
  })

  it("doesn't offer the director role to an admin, and locks a director's account", async () => {
    const user = userEvent.setup()
    renderApp('/staff', ADMIN)
    await tableRows()

    await user.click(screen.getByRole('button', { name: 'Create staff account' }))
    const roles = within(
      await screen.findByRole('region', { name: 'Create staff account' }),
    ).getByLabelText('Role')
    expect(within(roles).queryByRole('option', { name: 'Director' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    const joseph = (await tableRows()).find((row) => row.textContent?.includes('Joseph Atallah'))!
    await user.click(within(joseph).getByRole('button', { name: 'Joseph Atallah' }))
    const panel = await screen.findByRole('region', { name: 'Edit staff account' })
    expect(
      within(panel).getByText("Only the director can change a director's account."),
    ).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Save changes' })).toBeNull()
    expect(within(panel).queryByRole('button', { name: 'Turn off account' })).toBeNull()
  })

  it('turns an account off after asking, then on again', async () => {
    const user = userEvent.setup()
    renderApp('/staff', DIRECTOR)

    const dawi = (await tableRows()).find((row) => row.textContent?.includes('Mohammad Dawi'))!
    await user.click(within(dawi).getByRole('button', { name: 'Mohammad Dawi' }))
    await user.click(await screen.findByRole('button', { name: 'Turn off account' }))

    const confirm = screen.getByRole('alertdialog', { name: "Turn off Mohammad Dawi's account?" })
    await user.click(within(confirm).getByRole('button', { name: 'Turn off account' }))

    expect(await screen.findByText("Mohammad Dawi's account is turned off.")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('5 accounts, 4 active')).toBeInTheDocument())

    const again = (await tableRows()).find((row) => row.textContent?.includes('Mohammad Dawi'))!
    await user.click(within(again).getByRole('button', { name: 'Mohammad Dawi' }))
    await user.click(await screen.findByRole('button', { name: 'Turn on account' }))
    expect(await screen.findByText('Mohammad Dawi can sign in again.')).toBeInTheDocument()
  })

  it("won't let you change your own role or turn yourself off", async () => {
    const user = userEvent.setup()
    renderApp('/staff', DIRECTOR)

    const joseph = (await tableRows()).find((row) => row.textContent?.includes('Joseph Atallah'))!
    await user.click(within(joseph).getByRole('button', { name: 'Joseph Atallah' }))
    const panel = await screen.findByRole('region', { name: 'Edit staff account' })

    expect(within(panel).getByLabelText('Role')).toBeDisabled()
    expect(within(panel).getByText("You can't change your own role.")).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Turn off account' })).toBeNull()
  })

  it('is only open to the director and the admin', async () => {
    renderApp('/staff', 9)
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument()
  })

  it('opens an account by its address, with the way back', async () => {
    renderApp('/staff/4/edit', DIRECTOR)
    const panel = await screen.findByRole('region', { name: 'Edit staff account' })
    expect(within(panel).getByLabelText('Full name')).toHaveValue('Mohammad Dawi')
    const crumbs = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'Staff accounts' })).toHaveAttribute(
      'href',
      '/staff',
    )
  })

  it('says when the account in the address is not there', async () => {
    renderApp('/staff/999/edit', DIRECTOR)
    expect(await screen.findByText('Staff account not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to staff accounts' })).toHaveAttribute(
      'href',
      '/staff',
    )
  })

  it('asks before leaving with changes, and leaves after a save without asking', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/staff/new', DIRECTOR)
    const panel = await screen.findByRole('region', { name: 'Create staff account' })

    // Nothing typed yet: Cancel goes straight back
    await user.click(within(panel).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/staff'))

    await user.click(await screen.findByRole('button', { name: 'Create staff account' }))
    const again = await screen.findByRole('region', { name: 'Create staff account' })
    await user.type(within(again).getByLabelText('Full name'), 'Half typed')
    await user.click(within(again).getByRole('button', { name: 'Cancel' }))

    const ask = await screen.findByRole('alertdialog', { name: 'Discard your changes?' })
    await user.click(within(ask).getByRole('button', { name: 'Keep editing' }))
    expect(router.state.location.pathname).toBe('/staff/new')
    expect(within(again).getByLabelText('Full name')).toHaveValue('Half typed')

    await user.click(within(again).getByRole('button', { name: 'Cancel' }))
    await user.click(
      within(await screen.findByRole('alertdialog', { name: 'Discard your changes?' })).getByRole(
        'button',
        { name: 'Discard changes' },
      ),
    )
    await waitFor(() => expect(router.state.location.pathname).toBe('/staff'))
  })
})

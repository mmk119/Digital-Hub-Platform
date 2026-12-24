import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetCompanyMocks } from '../../mocks/companies'
import { resetPlacementMocks } from '../../mocks/placements'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'
import type { CompanyProfile } from './types'

beforeEach(() => {
  resetCompanyMocks()
  resetPlacementMocks()
})

async function openProfile(userId = 1) {
  const view = renderApp('/companies/1', userId)

  await screen.findByRole('heading', {
    name: 'Cedar Code Studio',
  })

  return view
}

async function openEditForm(browser: ReturnType<typeof userEvent.setup>) {
  await browser.click(screen.getByRole('button', { name: 'Edit company' }))

  // The form opens on its own page (SCRUM-107)
  return within(await screen.findByRole('region', { name: 'Edit company' }))
}

function mockPlacementOutcomes(outcomes: CompanyProfile['placements'][number]['outcome'][]) {
  server.use(
    http.get('*/api/companies/1', () => {
      const data: CompanyProfile = {
        companyId: 1,
        companyName: 'Cedar Code Studio',
        description: null,
        field: 'Software Development',
        location: 'Beirut',
        contactName: 'Ahmad Khalil',
        contactRole: null,
        contactPhone: null,
        contactEmail: 'ahmad@cedarcode.test',
        createdBy: 9,
        createdAt: '2026-11-01T09:00:00',
        placedCount: outcomes.length,
        keptCount: outcomes.filter((outcome) => outcome === 'Kept').length,
        hiringRequests: [],
        placements: outcomes.map((outcome, index) => ({
          placementId: index + 1,
          traineeId: index + 10,
          traineeName: `Test trainee ${index + 1}`,
          hiringRequestId: 1,
          roleTitle: 'Frontend developer',
          startDate: '2026-11-10',
          endDate: outcome === 'InInternship' ? null : '2026-12-10',
          outcome,
        })),
      }

      return HttpResponse.json({ data })
    }),
  )
}

describe('Company profile page', () => {
  it('displays the company information', async () => {
    await openProfile()

    expect(screen.getByRole('heading', { name: 'Cedar Code Studio' })).toBeInTheDocument()

    expect(screen.getByRole('heading', { name: 'About company' })).toBeInTheDocument()

    expect(
      screen.getByText('A software development company building web applications.'),
    ).toBeInTheDocument()

    expect(screen.getAllByText('Software Development').length).toBeGreaterThan(0)

    expect(screen.getAllByText('Beirut').length).toBeGreaterThan(0)
  })

  it('displays the company contact information', async () => {
    await openProfile()

    expect(screen.getByRole('heading', { name: 'Contact information' })).toBeInTheDocument()

    expect(screen.getByText('Ahmad Khalil')).toBeInTheDocument()
    expect(screen.getByText('Technical Manager')).toBeInTheDocument()

    expect(screen.getByRole('link', { name: '+961 70 123 456' })).toHaveAttribute(
      'href',
      'tel:+96170123456',
    )

    expect(screen.getByRole('link', { name: 'ahmad@cedarcode.test' })).toHaveAttribute(
      'href',
      'mailto:ahmad@cedarcode.test',
    )
  })

  it('displays the track record and retention rate', async () => {
    await openProfile()

    expect(screen.getByRole('heading', { name: 'Track record' })).toBeInTheDocument()

    expect(screen.getByText('Total placements')).toBeInTheDocument()
    expect(screen.getByText('Kept trainees')).toBeInTheDocument()
    expect(screen.getByText('Retention rate')).toBeInTheDocument()

    expect(screen.getByText('Total placements').parentElement).toHaveTextContent('2')

    expect(screen.getByText('Kept trainees').parentElement).toHaveTextContent('1')

    expect(screen.getByText('100%')).toBeInTheDocument()
  })

  it('displays the company hiring requests', async () => {
    await openProfile()

    const table = within(
      screen.getByRole('table', {
        name: 'Company hiring requests',
      }),
    )

    const request = table.getByRole('row', {
      name: /Frontend developer/,
    })

    expect(request).toHaveTextContent('Frontend developer')
    expect(request).toHaveTextContent('2')
    expect(request).toHaveTextContent('Dec 30, 2026')
    expect(request).toHaveTextContent('Closed')

    expect(table.getByRole('link', { name: 'Frontend developer' })).toHaveAttribute(
      'href',
      '/hiring-requests/1',
    )
  })

  it('displays the company placements and their outcomes', async () => {
    await openProfile()

    const table = within(
      screen.getByRole('table', {
        name: 'Company placements',
      }),
    )

    const mohammad = table.getByRole('row', {
      name: /Mohammad Kassem/,
    })

    const jeneen = table.getByRole('row', {
      name: /Jeneen Abou Laila/,
    })

    expect(mohammad).toHaveTextContent('Frontend developer')
    expect(mohammad).toHaveTextContent('Kept')
    expect(mohammad).toHaveTextContent('Nov 10, 2026')
    expect(mohammad).toHaveTextContent('Dec 10, 2026')

    expect(jeneen).toHaveTextContent('In internship')
    expect(jeneen).toHaveTextContent('Dec 1, 2026')
  })

  it('shows empty states for a company without requests or placements', async () => {
    renderApp('/companies/4', 1)

    expect(
      await screen.findByRole('heading', {
        name: 'Bekaa AgriTech',
      }),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('heading', {
        name: 'No hiring requests yet',
      }),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('heading', {
        name: 'No placements yet',
      }),
    ).toBeInTheDocument()

    expect(screen.getByText('Total placements').parentElement).toHaveTextContent('0')

    expect(screen.getByText('Kept trainees').parentElement).toHaveTextContent('0')

    expect(screen.getByText('Retention rate').parentElement).toHaveTextContent('No data yet')
  })

  it('allows the director to edit the company and create hiring requests', async () => {
    await openProfile(1)

    expect(screen.getByRole('button', { name: 'Edit company' })).toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'New hiring request' })).toBeInTheDocument()
  })

  it('allows the employment officer to manage the company', async () => {
    await openProfile(9)

    expect(screen.getByRole('button', { name: 'Edit company' })).toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'New hiring request' })).toBeInTheDocument()
  })

  it('allows the admin to view the profile without management actions', async () => {
    await openProfile(2)

    expect(screen.queryByRole('button', { name: 'Edit company' })).not.toBeInTheDocument()

    expect(screen.queryByRole('link', { name: 'New hiring request' })).not.toBeInTheDocument()

    const table = within(
      screen.getByRole('table', {
        name: 'Company hiring requests',
      }),
    )

    expect(table.getByText('Frontend developer')).toBeInTheDocument()

    expect(table.queryByRole('link', { name: 'Frontend developer' })).not.toBeInTheDocument()
  })

  it.each([
    { outcome: 'Left', label: 'Left', userId: 9 },
    { outcome: 'NotKept', label: 'Not kept', userId: 1 },
  ] as const)(
    'corrects a $label placement and refreshes the track record',
    async ({ outcome, label, userId }) => {
      const browser = userEvent.setup()
      await openProfile(userId)

      const placementRow = () =>
        within(screen.getByRole('table', { name: 'Company placements' })).getByRole('row', {
          name: /Mohammad Kassem/,
        })
      const openCorrection = async () => {
        await browser.click(
          within(placementRow()).getByRole('button', {
            name: 'Correct outcome for Mohammad Kassem',
          }),
        )
        return within(await screen.findByRole('dialog', { name: 'Correct outcome' }))
      }

      let dialog = await openCorrection()
      expect(dialog.getByLabelText('Outcome')).toHaveValue('Kept')
      expect(dialog.getByLabelText('End date')).toHaveValue('2026-12-10')
      await browser.selectOptions(dialog.getByLabelText('Outcome'), outcome)
      await browser.click(dialog.getByRole('button', { name: 'Save outcome' }))
      await waitFor(() => expect(placementRow()).toHaveTextContent(label))
      expect(screen.getByText('Kept trainees').parentElement).toHaveTextContent('0')
      expect(screen.getByText('Retention rate').parentElement).toHaveTextContent('0%')

      dialog = await openCorrection()
      expect(dialog.getByLabelText('Outcome')).toHaveValue(outcome)
      await browser.selectOptions(dialog.getByLabelText('Outcome'), 'Kept')
      await browser.click(dialog.getByRole('button', { name: 'Save outcome' }))
      await waitFor(() => expect(placementRow()).toHaveTextContent('Kept'))
      expect(screen.getByText('Kept trainees').parentElement).toHaveTextContent('1')
      expect(screen.getByText('Retention rate').parentElement).toHaveTextContent('100%')
    },
  )

  it('does not offer outcome correction to the admin', async () => {
    await openProfile(2)
    expect(screen.queryByRole('button', { name: /Correct outcome for/ })).not.toBeInTheDocument()
  })

  it('validates the end date and allows cancelling without saving', async () => {
    const browser = userEvent.setup()
    await openProfile(9)
    const row = within(screen.getByRole('table', { name: 'Company placements' })).getByRole('row', {
      name: /Mohammad Kassem/,
    })
    await browser.click(
      within(row).getByRole('button', { name: 'Correct outcome for Mohammad Kassem' }),
    )
    const dialog = within(await screen.findByRole('dialog', { name: 'Correct outcome' }))
    await browser.selectOptions(dialog.getByLabelText('Outcome'), 'Left')
    fireEvent.change(dialog.getByLabelText('End date'), { target: { value: '' } })
    await browser.click(dialog.getByRole('button', { name: 'Save outcome' }))
    expect(dialog.getByText('An end date is required for this outcome.')).toBeInTheDocument()
    await browser.click(dialog.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog', { name: 'Correct outcome' })).not.toBeInTheDocument()
    expect(row).toHaveTextContent('Kept')
  })

  it('keeps the correction form open when the server refuses another active placement', async () => {
    const browser = userEvent.setup()
    server.use(
      http.put('*/api/placements/:id', () =>
        HttpResponse.json(
          { error: 'This trainee already has an active placement.' },
          { status: 409 },
        ),
      ),
    )
    await openProfile(9)
    const row = within(screen.getByRole('table', { name: 'Company placements' })).getByRole('row', {
      name: /Mohammad Kassem/,
    })
    await browser.click(
      within(row).getByRole('button', { name: 'Correct outcome for Mohammad Kassem' }),
    )
    const dialog = within(await screen.findByRole('dialog', { name: 'Correct outcome' }))
    await browser.selectOptions(dialog.getByLabelText('Outcome'), 'InInternship')
    await browser.click(dialog.getByRole('button', { name: 'Save outcome' }))
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'This trainee already has an active placement.',
    )
    expect(screen.getByRole('dialog', { name: 'Correct outcome' })).toBeInTheDocument()
    expect(row).toHaveTextContent('Kept')
  })

  it('opens the edit form with the existing company information', async () => {
    const browser = userEvent.setup()
    await openProfile()

    const form = await openEditForm(browser)

    expect(form.getByLabelText(/Company name/)).toHaveValue('Cedar Code Studio')

    expect(form.getByLabelText('Description')).toHaveValue(
      'A software development company building web applications.',
    )

    expect(form.getByLabelText('Field')).toHaveValue('Software Development')

    expect(form.getByLabelText('Location')).toHaveValue('Beirut')
    expect(form.getByLabelText(/Contact name/)).toHaveValue('Ahmad Khalil')
    expect(form.getByLabelText('Contact role')).toHaveValue('Technical Manager')
    expect(form.getByLabelText('Contact phone')).toHaveValue('+961 70 123 456')

    expect(form.getByLabelText(/Contact email/)).toHaveValue('ahmad@cedarcode.test')
  })

  it('updates the company and refreshes its profile', async () => {
    const browser = userEvent.setup()
    await openProfile()

    const form = await openEditForm(browser)

    const name = form.getByLabelText(/Company name/)
    const location = form.getByLabelText('Location')

    await browser.clear(name)
    await browser.type(name, 'Cedar Digital Studio')

    await browser.clear(location)
    await browser.type(location, 'Sidon')

    await browser.click(form.getByRole('button', { name: 'Save changes' }))

    expect(
      await screen.findByRole('heading', {
        name: 'Cedar Digital Studio',
      }),
    ).toBeInTheDocument()

    expect(screen.getAllByText('Sidon').length).toBeGreaterThan(0)

    expect(screen.getByText('Changes saved.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Edit company' })).not.toBeInTheDocument()

    // Updating company details must not remove its track record.
    expect(screen.getByText('100%')).toBeInTheDocument()

    expect(screen.getByRole('table', { name: 'Company placements' })).toBeInTheDocument()
  })

  it('shows an error when updating to an existing company name', async () => {
    const browser = userEvent.setup()
    await openProfile()

    const form = await openEditForm(browser)
    const name = form.getByLabelText(/Company name/)

    await browser.clear(name)
    await browser.type(name, 'Phoenician Pay')

    await browser.click(form.getByRole('button', { name: 'Save changes' }))

    expect(await form.findByRole('alert')).toHaveTextContent(
      'A company with this name already exists.',
    )

    expect(screen.getByRole('region', { name: 'Edit company' })).toBeInTheDocument()
  })

  it('cancels editing without changing the company', async () => {
    const browser = userEvent.setup()
    await openProfile()

    const form = await openEditForm(browser)
    const name = form.getByLabelText(/Company name/)

    await browser.clear(name)
    await browser.type(name, 'Unsaved Company')

    await browser.click(form.getByRole('button', { name: 'Cancel' }))

    // Something was typed, so it asks first
    const ask = await screen.findByRole('alertdialog', { name: 'Discard your changes?' })
    await browser.click(within(ask).getByRole('button', { name: 'Discard changes' }))

    expect(await screen.findByRole('heading', { name: 'Cedar Code Studio' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Edit company' })).not.toBeInTheDocument()

    expect(screen.queryByText('Unsaved Company')).not.toBeInTheDocument()
  })

  it('shows a not found state for an unknown company', async () => {
    renderApp('/companies/999', 1)

    expect(
      await screen.findByRole('heading', {
        name: 'Company not found',
      }),
    ).toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'Back to companies' })).toHaveAttribute(
      'href',
      '/companies',
    )
  })

  it('shows a loading state while fetching the company', async () => {
    server.use(
      http.get('*/api/companies/:id', async () => {
        await delay(500)

        return HttpResponse.json({ error: 'Company not found.' }, { status: 404 })
      }),
    )

    renderApp('/companies/1', 1)

    expect(
      await screen.findByRole('status', {
        name: 'Loading company profile',
      }),
    ).toBeInTheDocument()

    expect(
      await screen.findByRole('heading', {
        name: 'Company not found',
      }),
    ).toBeInTheDocument()
  })

  it('shows a safe server error and reloads the profile when retried', async () => {
    const browser = userEvent.setup()

    server.use(
      http.get('*/api/companies/:id', () =>
        HttpResponse.json({ error: 'Could not load company profile.' }, { status: 500 }),
      ),
    )

    renderApp('/companies/1', 1)

    const alert = await screen.findByRole('alert')

    expect(alert).toHaveTextContent('Something went wrong on our side. Try again in a moment.')

    expect(alert).not.toHaveTextContent('Could not load company profile.')

    server.resetHandlers()

    await browser.click(within(alert).getByRole('button', { name: 'Try again' }))

    expect(
      await screen.findByRole('heading', {
        name: 'Cedar Code Studio',
      }),
    ).toBeInTheDocument()

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('navigates back to the companies list', async () => {
    const browser = userEvent.setup()
    const { router } = await openProfile()

    const breadcrumb = within(screen.getByRole('navigation', { name: 'Breadcrumb' }))

    await browser.click(breadcrumb.getByRole('link', { name: 'Companies' }))

    expect(
      await screen.findByRole('table', {
        name: 'Partner companies',
      }),
    ).toBeInTheDocument()

    expect(router.state.location.pathname).toBe('/companies')
  })

  it('navigates to a new hiring request with the company selected in the URL', async () => {
    const browser = userEvent.setup()
    const { router } = await openProfile()

    await browser.click(screen.getByRole('link', { name: 'New hiring request' }))

    expect(router.state.location.pathname).toBe('/hiring-requests/new')

    expect(router.state.location.search).toBe('?companyId=1')
  })
  it('shows no retention data when all placements are active', async () => {
    mockPlacementOutcomes(['InInternship', 'InInternship'])

    await openProfile()

    expect(screen.getByText('Total placements').parentElement).toHaveTextContent('2')

    expect(screen.getByText('Retention rate').parentElement).toHaveTextContent('No data yet')
  })

  it('calculates retention using only finished placements', async () => {
    mockPlacementOutcomes(['Kept', 'NotKept', 'Left', 'InInternship'])

    await openProfile()

    expect(screen.getByText('Total placements').parentElement).toHaveTextContent('4')

    expect(screen.getByText('Kept trainees').parentElement).toHaveTextContent('1')

    expect(screen.getByText('Retention rate').parentElement).toHaveTextContent('33%')
  })
})

import { screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetCompanyMocks } from '../../mocks/companies'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'

beforeEach(() => {
  resetCompanyMocks()
})

async function openPage(userId = 1) {
  const view = renderApp('/companies', userId)

  await screen.findByRole('table', {
    name: 'Partner companies',
  })

  return view
}

function companiesTable() {
  return within(
    screen.getByRole('table', {
      name: 'Partner companies',
    }),
  )
}

async function fillCompanyForm(browser: ReturnType<typeof userEvent.setup>, companyName: string) {
  // The form opens on its own page (SCRUM-107)
  const dialog = await screen.findByRole('region', {
    name: 'Add company',
  })

  const form = within(dialog)

  await browser.type(form.getByLabelText(/Company name/), companyName)
  await browser.type(form.getByLabelText(/Contact name/), 'Ali Hassan')
  await browser.type(form.getByLabelText(/Contact email/), 'ali@example.test')

  return form
}

describe('Companies page', () => {
  it('shows companies and their placement counts', async () => {
    await openPage()

    expect(screen.getByRole('heading', { name: 'Partner companies' })).toBeInTheDocument()

    expect(screen.getByText('4 companies · 2 placements')).toBeInTheDocument()

    const table = companiesTable()

    expect(table.getByText('Cedar Code Studio')).toBeInTheDocument()
    expect(table.getByText('Phoenician Pay')).toBeInTheDocument()
    expect(table.getByText('Tyre Tech Labs')).toBeInTheDocument()
    expect(table.getByText('Bekaa AgriTech')).toBeInTheDocument()

    const cedar = table.getByRole('row', {
      name: /Cedar Code Studio/,
    })

    expect(cedar).toHaveTextContent('2 placed, 1 kept')
  })

  it('searches companies by name', async () => {
    const browser = userEvent.setup()
    await openPage()

    await browser.type(screen.getByRole('searchbox', { name: 'Search companies' }), 'cedar')

    const table = companiesTable()

    expect(table.getByText('Cedar Code Studio')).toBeInTheDocument()
    expect(table.queryByText('Phoenician Pay')).not.toBeInTheDocument()
    expect(table.queryByText('Tyre Tech Labs')).not.toBeInTheDocument()
    expect(table.queryByText('Bekaa AgriTech')).not.toBeInTheDocument()
  })

  it('searches companies by contact name', async () => {
    const browser = userEvent.setup()
    await openPage()

    await browser.type(screen.getByRole('searchbox', { name: 'Search companies' }), 'sara hassan')

    const table = companiesTable()

    expect(table.getByText('Phoenician Pay')).toBeInTheDocument()
    expect(table.queryByText('Cedar Code Studio')).not.toBeInTheDocument()
  })

  it('filters companies by field', async () => {
    const browser = userEvent.setup()
    await openPage()

    await browser.selectOptions(
      screen.getByRole('combobox', { name: 'Filter by field' }),
      'Fintech',
    )

    const table = companiesTable()

    expect(table.getByText('Phoenician Pay')).toBeInTheDocument()
    expect(table.queryByText('Cedar Code Studio')).not.toBeInTheDocument()
    expect(table.queryByText('Tyre Tech Labs')).not.toBeInTheDocument()
  })

  it('filters companies by location', async () => {
    const browser = userEvent.setup()
    await openPage()

    await browser.selectOptions(
      screen.getByRole('combobox', { name: 'Filter by location' }),
      'Tyre',
    )

    const table = companiesTable()

    expect(table.getByText('Tyre Tech Labs')).toBeInTheDocument()
    expect(table.queryByText('Cedar Code Studio')).not.toBeInTheDocument()
    expect(table.queryByText('Phoenician Pay')).not.toBeInTheDocument()
  })

  it('combines field, location and search filters', async () => {
    const browser = userEvent.setup()
    await openPage()

    await browser.selectOptions(
      screen.getByRole('combobox', { name: 'Filter by field' }),
      'Software Development',
    )

    await browser.selectOptions(
      screen.getByRole('combobox', { name: 'Filter by location' }),
      'Beirut',
    )

    await browser.type(screen.getByRole('searchbox', { name: 'Search companies' }), 'Ahmad')

    const table = companiesTable()

    expect(table.getByText('Cedar Code Studio')).toBeInTheDocument()
    expect(table.queryByText('Tyre Tech Labs')).not.toBeInTheDocument()
    expect(table.queryByText('Phoenician Pay')).not.toBeInTheDocument()
  })

  it('shows an empty state when no companies match', async () => {
    const browser = userEvent.setup()
    await openPage()

    await browser.type(
      screen.getByRole('searchbox', { name: 'Search companies' }),
      'Unknown company',
    )

    expect(screen.getByRole('heading', { name: 'No companies found' })).toBeInTheDocument()

    expect(screen.queryByRole('table', { name: 'Partner companies' })).not.toBeInTheDocument()
  })

  it('clears filters and restores the companies list', async () => {
    const browser = userEvent.setup()
    await openPage()

    const search = screen.getByRole('searchbox', {
      name: 'Search companies',
    })

    const field = screen.getByRole('combobox', {
      name: 'Filter by field',
    })

    const location = screen.getByRole('combobox', {
      name: 'Filter by location',
    })

    await browser.type(search, 'Cedar')
    await browser.selectOptions(field, 'Software Development')
    await browser.selectOptions(location, 'Beirut')

    await browser.click(screen.getByRole('button', { name: 'Clear filters' }))

    expect(search).toHaveValue('')
    expect(field).toHaveValue('')
    expect(location).toHaveValue('')

    expect(companiesTable().getAllByRole('rowheader')).toHaveLength(4)
  })

  it('allows the director to add a company', async () => {
    await openPage(1)

    expect(screen.getByRole('button', { name: 'Add company' })).toBeInTheDocument()
  })

  it('allows the employment officer to add a company', async () => {
    await openPage(9)

    expect(screen.getByRole('button', { name: 'Add company' })).toBeInTheDocument()
  })

  it('allows the admin to view companies but not add them', async () => {
    await openPage(2)

    expect(companiesTable().getByText('Cedar Code Studio')).toBeInTheDocument()

    expect(screen.queryByRole('button', { name: 'Add company' })).not.toBeInTheDocument()
  })

  it('adds a company and refreshes the companies list', async () => {
    const browser = userEvent.setup()
    await openPage()

    await browser.click(screen.getByRole('button', { name: 'Add company' }))

    const form = await fillCompanyForm(browser, 'New Tech Company')

    await browser.type(form.getByLabelText('Field'), 'Technology')
    await browser.type(form.getByLabelText('Location'), 'Sidon')

    await browser.click(form.getByRole('button', { name: 'Add company' }))

    expect(await screen.findByText('Company added successfully.')).toBeInTheDocument()

    await waitFor(() => {
      expect(companiesTable().getByText('New Tech Company')).toBeInTheDocument()
    })

    expect(screen.getByText('5 companies · 2 placements')).toBeInTheDocument()

    expect(screen.queryByRole('region', { name: 'Add company' })).not.toBeInTheDocument()
  })

  it('shows an error when the company name already exists', async () => {
    const browser = userEvent.setup()
    await openPage()

    await browser.click(screen.getByRole('button', { name: 'Add company' }))

    const form = await fillCompanyForm(browser, 'Cedar Code Studio')

    await browser.click(form.getByRole('button', { name: 'Add company' }))

    expect(await form.findByRole('alert')).toHaveTextContent(
      'A company with this name already exists.',
    )

    expect(screen.getByRole('region', { name: 'Add company' })).toBeInTheDocument()
  })

  it('shows custom required field errors when the form is empty', async () => {
    const browser = userEvent.setup()
    await openPage()

    await browser.click(screen.getByRole('button', { name: 'Add company' }))

    const form = within(await screen.findByRole('region', { name: 'Add company' }))

    await browser.click(form.getByRole('button', { name: 'Add company' }))

    expect(form.getByText('Enter the company name.')).toBeInTheDocument()
    expect(form.getByText('Enter the contact name.')).toBeInTheDocument()
    expect(form.getByText('Enter the contact email.')).toBeInTheDocument()

    expect(form.getByLabelText(/Company name/)).toHaveAttribute('aria-invalid', 'true')
    expect(form.getByLabelText(/Contact name/)).toHaveAttribute('aria-invalid', 'true')
    expect(form.getByLabelText(/Contact email/)).toHaveAttribute('aria-invalid', 'true')
  })

  it('shows the standard message when the API returns field errors', async () => {
    const browser = userEvent.setup()
    await openPage()

    await browser.click(screen.getByRole('button', { name: 'Add company' }))

    const form = await fillCompanyForm(browser, 'New Tech Company')

    const email = form.getByLabelText(/Contact email/)

    await browser.clear(email)
    await browser.type(email, 'invalid-email')

    await browser.click(form.getByRole('button', { name: 'Add company' }))

    expect(await form.findByRole('alert')).toHaveTextContent('Check the fields marked in red.')

    expect(form.getByText('Enter a valid email address.')).toBeInTheDocument()
    expect(email).toHaveAttribute('aria-invalid', 'true')

    expect(form.queryByText('Validation failed.')).not.toBeInTheDocument()
  })

  it('rejects duplicate company names with different letter case', async () => {
    const browser = userEvent.setup()
    await openPage()

    await browser.click(screen.getByRole('button', { name: 'Add company' }))

    const form = await fillCompanyForm(browser, 'cedar code studio')

    await browser.click(form.getByRole('button', { name: 'Add company' }))

    expect(await form.findByRole('alert')).toHaveTextContent(
      'A company with this name already exists.',
    )

    expect(screen.getByRole('region', { name: 'Add company' })).toBeInTheDocument()
  })

  it('closes the add company form without saving', async () => {
    const browser = userEvent.setup()
    await openPage()

    await browser.click(screen.getByRole('button', { name: 'Add company' }))

    const form = await fillCompanyForm(browser, 'Unsaved Company')

    await browser.click(form.getByRole('button', { name: 'Cancel' }))

    // Something was typed, so it asks first
    const ask = await screen.findByRole('alertdialog', { name: 'Discard your changes?' })
    await browser.click(within(ask).getByRole('button', { name: 'Discard changes' }))

    expect(await screen.findByText('4 companies · 2 placements')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Add company' })).not.toBeInTheDocument()
    expect(companiesTable().queryByText('Unsaved Company')).not.toBeInTheDocument()
  })

  it('shows an empty state when there are no companies', async () => {
    server.use(http.get('*/api/companies', () => HttpResponse.json({ data: [] })))

    renderApp('/companies', 1)

    expect(await screen.findByRole('heading', { name: 'No companies yet' })).toBeInTheDocument()

    expect(screen.getByText('0 companies · 0 placements')).toBeInTheDocument()
  })

  it('shows a loading state while fetching companies', async () => {
    server.use(
      http.get('*/api/companies', async () => {
        await delay(500)
        return HttpResponse.json({ data: [] })
      }),
    )

    renderApp('/companies', 1)

    expect(
      await screen.findByRole('status', {
        name: 'Loading Partner companies',
      }),
    ).toBeInTheDocument()

    expect(await screen.findByRole('heading', { name: 'No companies yet' })).toBeInTheDocument()
  })

  it('shows an API error and reloads the list when retried', async () => {
    const browser = userEvent.setup()

    server.use(
      http.get('*/api/companies', () =>
        HttpResponse.json({ error: 'Could not load companies.' }, { status: 500 }),
      ),
    )

    renderApp('/companies', 1)

    const alert = await screen.findByRole('alert')

    expect(alert).toHaveTextContent('Something went wrong on our side. Try again in a moment.')

    expect(alert).not.toHaveTextContent('Could not load companies.')

    // Restore the successful companies handler before retrying.
    server.resetHandlers()

    await browser.click(within(alert).getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('table', { name: 'Partner companies' })).toBeInTheDocument()

    expect(companiesTable().getByText('Cedar Code Studio')).toBeInTheDocument()

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('opens the selected company profile', async () => {
    const browser = userEvent.setup()
    const { router } = await openPage()

    await browser.click(
      companiesTable().getByRole('link', {
        name: 'Cedar Code Studio',
      }),
    )

    expect(
      await screen.findByRole('heading', {
        name: 'Cedar Code Studio',
      }),
    ).toBeInTheDocument()

    expect(router.state.location.pathname).toBe('/companies/1')
  })
})

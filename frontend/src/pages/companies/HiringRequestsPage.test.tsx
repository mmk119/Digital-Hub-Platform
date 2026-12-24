import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetCompanyMocks } from '../../mocks/companies'
import { resetHiringRequestMocks } from '../../mocks/hiringRequests'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'

beforeEach(() => {
  resetCompanyMocks()
  resetHiringRequestMocks()
})

async function requestsTable() {
  return screen.findByRole('table', {
    name: 'Hiring requests',
  })
}

describe('Hiring requests page', () => {
  it('displays all hiring requests with their companies', async () => {
    renderApp('/hiring-requests', 9)

    const table = within(await requestsTable())

    expect(table.getByText('Backend developer')).toBeInTheDocument()
    expect(table.getByText('Frontend developer')).toBeInTheDocument()
    expect(table.getByText('Junior React developer')).toBeInTheDocument()
    expect(table.getByText('Full stack developer')).toBeInTheDocument()
    expect(table.getByText('Frontend intern')).toBeInTheDocument()

    expect(table.getAllByRole('row')).toHaveLength(6)
  })

  it('displays all hiring request statuses', async () => {
    renderApp('/hiring-requests', 9)

    const table = within(await requestsTable())

    for (const status of ['Open', 'Matching', 'Sent', 'Closed', 'Cancelled']) {
      expect(table.getByText(status)).toBeInTheDocument()
    }
  })

  it('displays trainee counts and the request summary', async () => {
    renderApp('/hiring-requests', 9)

    const table = within(await requestsTable())

    const row = table.getByRole('row', {
      name: /Junior React developer/i,
    })

    expect(row).toHaveTextContent('4 sent')
    expect(row).toHaveTextContent('1 accepted')

    expect(screen.getByText('1 open, 1 sent to a company')).toBeInTheDocument()
  })

  it('searches requests by company name', async () => {
    const browser = userEvent.setup()

    renderApp('/hiring-requests', 9)
    await requestsTable()

    await browser.type(screen.getByLabelText('Search', { exact: true }), 'Phoenician')

    const table = within(await requestsTable())

    expect(table.getByText('Backend developer')).toBeInTheDocument()
    expect(table.getByText('Full stack developer')).toBeInTheDocument()

    expect(table.queryByText('Junior React developer')).not.toBeInTheDocument()

    expect(table.getAllByRole('row')).toHaveLength(3)
  })

  it('searches requests by role title regardless of letter case', async () => {
    const browser = userEvent.setup()

    renderApp('/hiring-requests', 9)
    await requestsTable()

    await browser.type(screen.getByLabelText('Search', { exact: true }), 'REACT')

    const table = within(await requestsTable())

    expect(table.getByText('Junior React developer')).toBeInTheDocument()

    expect(table.queryByText('Backend developer')).not.toBeInTheDocument()

    expect(table.getAllByRole('row')).toHaveLength(2)
  })

  it('filters requests by status', async () => {
    const browser = userEvent.setup()

    renderApp('/hiring-requests', 9)
    await requestsTable()

    await browser.selectOptions(screen.getByLabelText('Status', { exact: true }), 'Open')

    await waitFor(() => {
      const table = within(screen.getByRole('table', { name: 'Hiring requests' }))

      expect(table.getByText('Backend developer')).toBeInTheDocument()

      expect(table.queryByText('Full stack developer')).not.toBeInTheDocument()

      expect(table.getAllByRole('row')).toHaveLength(2)
    })
  })

  it('filters requests by company', async () => {
    const browser = userEvent.setup()

    renderApp('/hiring-requests', 9)
    await requestsTable()

    await browser.selectOptions(screen.getByLabelText('Company', { exact: true }), '2')

    await waitFor(() => {
      const table = within(screen.getByRole('table', { name: 'Hiring requests' }))

      expect(table.getByText('Backend developer')).toBeInTheDocument()

      expect(table.getByText('Full stack developer')).toBeInTheDocument()

      expect(table.getAllByRole('row')).toHaveLength(3)
    })
  })

  it('combines status and company filters', async () => {
    const browser = userEvent.setup()

    renderApp('/hiring-requests', 9)
    await requestsTable()

    await browser.selectOptions(screen.getByLabelText('Company', { exact: true }), '2')

    await browser.selectOptions(screen.getByLabelText('Status', { exact: true }), 'Matching')

    await waitFor(() => {
      const table = within(screen.getByRole('table', { name: 'Hiring requests' }))

      expect(table.getByText('Full stack developer')).toBeInTheDocument()

      expect(table.queryByText('Backend developer')).not.toBeInTheDocument()

      expect(table.getAllByRole('row')).toHaveLength(2)
    })
  })

  it('shows an empty state when no request matches the search', async () => {
    const browser = userEvent.setup()

    renderApp('/hiring-requests', 9)
    await requestsTable()

    await browser.type(screen.getByLabelText('Search', { exact: true }), 'Nonexistent developer')

    expect(await screen.findByText('No hiring requests found')).toBeInTheDocument()

    expect(screen.getByText('Try a different search or clear the filters.')).toBeInTheDocument()
  })

  it('clears all filters and restores the complete list', async () => {
    const browser = userEvent.setup()

    renderApp('/hiring-requests', 9)
    await requestsTable()

    await browser.selectOptions(screen.getByLabelText('Company', { exact: true }), '2')

    await browser.selectOptions(screen.getByLabelText('Status', { exact: true }), 'Open')

    await browser.type(screen.getByLabelText('Search', { exact: true }), 'Backend')

    await requestsTable()

    await browser.click(screen.getByRole('button', { name: 'Clear filters' }))

    expect(screen.getByLabelText('Search', { exact: true })).toHaveValue('')
    expect(screen.getByLabelText('Status', { exact: true })).toHaveValue('')
    expect(screen.getByLabelText('Company', { exact: true })).toHaveValue('')

    await waitFor(() => {
      const table = within(screen.getByRole('table', { name: 'Hiring requests' }))

      expect(table.getAllByRole('row')).toHaveLength(6)
    })
  })

  it('allows the Director to create a hiring request', async () => {
    renderApp('/hiring-requests', 1)
    await requestsTable()

    expect(screen.getByRole('button', { name: 'Create hiring request' })).toBeInTheDocument()
  })

  it('allows the Employment Officer to create a hiring request', async () => {
    renderApp('/hiring-requests', 9)
    await requestsTable()

    expect(screen.getByRole('button', { name: 'Create hiring request' })).toBeInTheDocument()
  })

  it('shows hiring requests to the Lead Trainer without create actions', async () => {
    renderApp('/hiring-requests', 3)
    await requestsTable()

    expect(screen.queryByRole('button', { name: 'Create hiring request' })).not.toBeInTheDocument()
  })

  it('shows an empty state when no requests exist', async () => {
    server.use(http.get('*/api/hiring-requests', () => HttpResponse.json({ data: [] })))

    renderApp('/hiring-requests', 9)

    expect(await screen.findByText('No hiring requests yet')).toBeInTheDocument()

    expect(
      screen.getByText('Hiring requests from partner companies will appear here.'),
    ).toBeInTheDocument()
  })

  it('shows a loading state while requests are being fetched', async () => {
    server.use(
      http.get('*/api/hiring-requests', async () => {
        await delay(500)

        return HttpResponse.json({ data: [] })
      }),
    )

    renderApp('/hiring-requests', 9)

    expect(
      await screen.findByRole('status', {
        name: /loading hiring requests/i,
      }),
    ).toBeInTheDocument()

    expect(await screen.findByText('No hiring requests yet')).toBeInTheDocument()
  })

  it('shows a safe error message and allows retrying', async () => {
    const browser = userEvent.setup()

    server.use(
      http.get('*/api/hiring-requests', () =>
        HttpResponse.json({ error: 'Internal database error.' }, { status: 500 }),
      ),
    )

    renderApp('/hiring-requests', 9)

    const alert = await screen.findByRole('alert')

    expect(alert).toHaveTextContent('Something went wrong on our side. Try again in a moment.')

    expect(alert).not.toHaveTextContent('Internal database error.')

    server.resetHandlers()

    await browser.click(screen.getByRole('button', { name: 'Try again' }))

    const table = within(await requestsTable())

    expect(table.getByText('Backend developer')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('navigates to the hiring request detail page', async () => {
    const browser = userEvent.setup()

    const { router } = renderApp('/hiring-requests', 9)

    const table = within(await requestsTable())

    await browser.click(table.getByRole('link', { name: 'Backend developer' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/hiring-requests/2')
    })

    expect(
      await screen.findByRole('heading', {
        name: 'Backend developer',
      }),
    ).toBeInTheDocument()
  })

  it('navigates to the create hiring request page', async () => {
    const browser = userEvent.setup()

    const { router } = renderApp('/hiring-requests', 9)

    await requestsTable()

    await browser.click(screen.getByRole('button', { name: 'Create hiring request' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/hiring-requests/new')
    })

    expect(
      await screen.findByRole('region', {
        name: 'Create hiring request',
      }),
    ).toBeInTheDocument()
  })
  it('denies access to a regular Trainer', async () => {
    renderApp('/hiring-requests', 4)

    expect(
      await screen.findByRole('heading', {
        name: "You don't have access to this page",
      }),
    ).toBeInTheDocument()

    expect(
      screen.queryByRole('table', {
        name: 'Hiring requests',
      }),
    ).not.toBeInTheDocument()
  })
})

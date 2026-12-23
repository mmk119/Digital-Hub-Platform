import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetCompanyMocks } from '../../mocks/companies'
import { resetHiringRequestMocks } from '../../mocks/hiringRequests'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'
import type { HiringRequestDetail } from './types'

beforeEach(() => {
  resetCompanyMocks()
  resetHiringRequestMocks()
})

const sampleRequest: HiringRequestDetail = {
  hiringRequestId: 2,
  companyId: 2,
  companyName: 'Phoenician Pay',
  roleTitle: 'Backend developer',
  developersNeeded: 2,
  deadline: '2026-12-31',
  status: 'Open',
  createdBy: 9,
  createdAt: '2026-11-06T09:00:00',
  sentCount: 0,
  acceptedCount: 0,
  jdUrl: '/api/hiring-requests/2/jd',
  warning: null,
}

async function renderDetails(requestId = 2, userId = 9) {
  const browser = userEvent.setup()

  const { router } = renderApp(`/hiring-requests/${requestId}`, userId)

  await screen.findByRole('heading', {
    name: 'Request information',
  })

  return { browser, router }
}

function expectStatus(status: string) {
  const section = screen.getByRole('heading', { name: 'Request information' }).closest('section')

  if (!section) {
    throw new Error('Request information section is missing.')
  }

  expect(within(section).getByText(status, { exact: true })).toBeInTheDocument()
}

describe('Hiring request detail page', () => {
  it('displays the hiring request information', async () => {
    await renderDetails()

    expect(
      screen.getByRole('heading', {
        name: 'Backend developer',
      }),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('link', {
        name: 'Phoenician Pay',
      }),
    ).toHaveAttribute('href', '/companies/2')

    expect(screen.getByText('Dec 31, 2026')).toBeInTheDocument()

    expect(screen.getByText('Nov 6, 2026')).toBeInTheDocument()

    expectStatus('Open')
  })

  it('displays the needed, sent and accepted trainee counts', async () => {
    await renderDetails(3)

    const section = screen
      .getByRole('heading', {
        name: 'Matching overview',
      })
      .closest('section')

    if (!section) {
      throw new Error('Matching overview section is missing.')
    }

    const overview = within(section)

    expect(overview.getByText('Needed').parentElement).toHaveTextContent('3')

    expect(overview.getByText('Sent').parentElement).toHaveTextContent('4')

    expect(overview.getByText('Accepted').parentElement).toHaveTextContent('1')
  })

  it('shows a readable fallback when no deadline exists', async () => {
    await renderDetails(5)

    expect(screen.getByText('No deadline')).toBeInTheDocument()
  })

  it('displays the authenticated JD link', async () => {
    await renderDetails()

    const link = screen.getByRole('link', {
      name: 'View PDF',
    })

    expect(link).toHaveAttribute(
      'href',
      `${import.meta.env.VITE_API_URL ?? ''}/api/hiring-requests/2/jd`,
    )

    expect(link).toHaveAttribute('target', '_blank')

    expect(link).toHaveAttribute('rel', 'noopener noreferrer')

    expect(
      screen.getByRole('button', {
        name: 'Download PDF',
      }),
    ).toBeEnabled()
  })

  it('displays the PDF extraction warning when returned by the API', async () => {
    const warning = "We couldn't read the text in this job description."

    server.use(
      http.get('*/api/hiring-requests/2', () =>
        HttpResponse.json({
          data: {
            ...sampleRequest,
            warning,
          },
        }),
      ),
    )

    await renderDetails()

    expect(screen.getByText(warning)).toBeInTheDocument()
  })

  it('shows an error when the JD file cannot be downloaded', async () => {
    server.use(
      http.get('*/api/hiring-requests/2/jd', () =>
        HttpResponse.json({ error: 'File not found.' }, { status: 404 }),
      ),
    )

    const { browser } = await renderDetails()

    await browser.click(
      screen.getByRole('button', {
        name: 'Download PDF',
      }),
    )

    expect(await screen.findByText('File not found.')).toBeInTheDocument()

    expect(
      screen.getByRole('button', {
        name: 'Download PDF',
      }),
    ).toBeEnabled()
  })

  it('allows the Director to manage a hiring request', async () => {
    await renderDetails(2, 1)

    expect(
      screen.getByRole('button', {
        name: 'Cancel request',
      }),
    ).toBeEnabled()
  })

  it('allows the Employment Officer to manage a hiring request', async () => {
    await renderDetails(2, 9)

    expect(
      screen.getByRole('button', {
        name: 'Cancel request',
      }),
    ).toBeEnabled()
  })

  it('allows the Lead Trainer to read details without management actions', async () => {
    await renderDetails(2, 3)

    expect(
      screen.queryByRole('button', {
        name: 'Cancel request',
      }),
    ).not.toBeInTheDocument()

    expect(
      screen.queryByRole('button', {
        name: 'Close request',
      }),
    ).not.toBeInTheDocument()

    expect(
      screen.queryByRole('link', {
        name: 'Phoenician Pay',
      }),
    ).not.toBeInTheDocument()

    expect(
      screen.getByRole('link', {
        name: 'View PDF',
      }),
    ).toBeInTheDocument()
  })

  it('allows cancellation but not closing when the request is Open', async () => {
    await renderDetails(2)

    expect(
      screen.getByRole('button', {
        name: 'Cancel request',
      }),
    ).toBeInTheDocument()

    expect(
      screen.queryByRole('button', {
        name: 'Close request',
      }),
    ).not.toBeInTheDocument()
  })

  it('allows cancellation when the request is Matching', async () => {
    await renderDetails(4)

    expectStatus('Matching')

    expect(
      screen.getByRole('button', {
        name: 'Cancel request',
      }),
    ).toBeInTheDocument()

    expect(
      screen.queryByRole('button', {
        name: 'Close request',
      }),
    ).not.toBeInTheDocument()
  })

  it('allows closing but not cancellation when the request is Sent', async () => {
    await renderDetails(3)

    expect(
      screen.getByRole('button', {
        name: 'Close request',
      }),
    ).toBeInTheDocument()

    expect(
      screen.queryByRole('button', {
        name: 'Cancel request',
      }),
    ).not.toBeInTheDocument()
  })

  it('does not allow management actions for a Closed request', async () => {
    await renderDetails(1)

    expectStatus('Closed')

    expect(
      screen.queryByRole('button', {
        name: 'Cancel request',
      }),
    ).not.toBeInTheDocument()

    expect(
      screen.queryByRole('button', {
        name: 'Close request',
      }),
    ).not.toBeInTheDocument()
  })

  it('does not allow management actions for a Cancelled request', async () => {
    await renderDetails(5)

    expectStatus('Cancelled')

    expect(
      screen.queryByRole('button', {
        name: 'Cancel request',
      }),
    ).not.toBeInTheDocument()

    expect(
      screen.queryByRole('button', {
        name: 'Close request',
      }),
    ).not.toBeInTheDocument()
  })

  it('cancels an Open hiring request after confirmation', async () => {
    const { browser } = await renderDetails(2)

    await browser.click(
      screen.getByRole('button', {
        name: 'Cancel request',
      }),
    )

    const dialog = within(
      await screen.findByRole('alertdialog', {
        name: 'Cancel hiring request?',
      }),
    )

    await browser.click(
      dialog.getByRole('button', {
        name: 'Cancel request',
      }),
    )

    await waitFor(() => {
      expectStatus('Cancelled')
    })

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

    expect(
      screen.queryByRole('button', {
        name: 'Cancel request',
      }),
    ).not.toBeInTheDocument()
  })

  it('cancels a Matching hiring request after confirmation', async () => {
    const { browser } = await renderDetails(4)

    await browser.click(
      screen.getByRole('button', {
        name: 'Cancel request',
      }),
    )

    const dialog = within(
      await screen.findByRole('alertdialog', {
        name: 'Cancel hiring request?',
      }),
    )

    await browser.click(
      dialog.getByRole('button', {
        name: 'Cancel request',
      }),
    )

    await waitFor(() => {
      expectStatus('Cancelled')
    })
  })

  it('refuses to close a Sent hiring request with unanswered trainees', async () => {
    const { browser } = await renderDetails(3)

    await browser.click(
      screen.getByRole('button', {
        name: 'Close request',
      }),
    )

    const dialog = within(
      await screen.findByRole('alertdialog', {
        name: 'Close hiring request?',
      }),
    )

    await browser.click(
      dialog.getByRole('button', {
        name: 'Close request',
      }),
    )

    expect(
      await dialog.findByText("Record the company's answer for every sent trainee before closing."),
    ).toBeInTheDocument()
    expectStatus('Sent')
    expect(dialog.getByRole('button', { name: 'Close request' })).toBeEnabled()
    await browser.click(dialog.getByRole('button', { name: 'Keep request' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('keeps the original status when confirmation is dismissed', async () => {
    let patchCalls = 0

    server.use(
      http.patch('*/api/hiring-requests/2/status', () => {
        patchCalls += 1

        return HttpResponse.json({
          data: {
            ...sampleRequest,
            status: 'Cancelled',
          },
        })
      }),
    )

    const { browser } = await renderDetails(2)

    await browser.click(
      screen.getByRole('button', {
        name: 'Cancel request',
      }),
    )

    const dialog = within(
      await screen.findByRole('alertdialog', {
        name: 'Cancel hiring request?',
      }),
    )

    await browser.click(
      dialog.getByRole('button', {
        name: 'Keep request',
      }),
    )

    expectStatus('Open')
    expect(patchCalls).toBe(0)

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('shows a conflict error without changing the request status', async () => {
    server.use(
      http.patch('*/api/hiring-requests/2/status', () =>
        HttpResponse.json({ error: 'This status change is not allowed.' }, { status: 409 }),
      ),
    )

    const { browser } = await renderDetails(2)

    await browser.click(
      screen.getByRole('button', {
        name: 'Cancel request',
      }),
    )

    const dialog = within(
      await screen.findByRole('alertdialog', {
        name: 'Cancel hiring request?',
      }),
    )

    await browser.click(
      dialog.getByRole('button', {
        name: 'Cancel request',
      }),
    )

    expect(await dialog.findByText('This status change is not allowed.')).toBeInTheDocument()

    expectStatus('Open')

    expect(
      dialog.getByRole('button', {
        name: 'Cancel request',
      }),
    ).toBeEnabled()
  })

  it('shows a not found state for a nonexistent hiring request', async () => {
    renderApp('/hiring-requests/99999', 9)

    expect(await screen.findByText('Hiring request not found')).toBeInTheDocument()

    expect(
      screen.getByRole('link', {
        name: 'Back to hiring requests',
      }),
    ).toHaveAttribute('href', '/hiring-requests')
  })

  it('shows a loading state while the request is being fetched', async () => {
    server.use(
      http.get('*/api/hiring-requests/2', async () => {
        await delay(500)

        return HttpResponse.json({
          data: sampleRequest,
        })
      }),
    )

    renderApp('/hiring-requests/2', 9)

    expect(
      await screen.findByRole('status', {
        name: /loading hiring request/i,
      }),
    ).toBeInTheDocument()

    expect(
      await screen.findByRole('heading', {
        name: 'Backend developer',
      }),
    ).toBeInTheDocument()
  })

  it('shows a safe server error and allows retrying', async () => {
    const browser = userEvent.setup()

    server.use(
      http.get('*/api/hiring-requests/2', () =>
        HttpResponse.json({ error: 'Internal database error.' }, { status: 500 }),
      ),
    )

    renderApp('/hiring-requests/2', 9)

    const alert = await screen.findByRole('alert')

    expect(alert).toHaveTextContent('Something went wrong on our side. Try again in a moment.')

    expect(alert).not.toHaveTextContent('Internal database error.')

    server.resetHandlers()

    await browser.click(
      screen.getByRole('button', {
        name: 'Try again',
      }),
    )

    expect(
      await screen.findByRole('heading', {
        name: 'Backend developer',
      }),
    ).toBeInTheDocument()

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('returns to the hiring requests list through the breadcrumb', async () => {
    const { browser, router } = await renderDetails()

    const breadcrumb = within(
      screen.getByRole('navigation', {
        name: 'Breadcrumb',
      }),
    )

    await browser.click(
      breadcrumb.getByRole('link', {
        name: 'Hiring requests',
      }),
    )

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/hiring-requests')
    })

    expect(
      await screen.findByRole('table', {
        name: 'Hiring requests',
      }),
    ).toBeInTheDocument()
  })
  it('denies detail access to a regular Trainer', async () => {
    renderApp('/hiring-requests/2', 4)

    expect(
      await screen.findByRole('heading', {
        name: "You don't have access to this page",
      }),
    ).toBeInTheDocument()

    expect(
      screen.queryByRole('heading', {
        name: 'Request information',
      }),
    ).not.toBeInTheDocument()
  })
})

it('shows a pasted JD and hides PDF actions', async () => {
  const jdText = 'React, TypeScript and PostgreSQL developer with experience building REST APIs.'
  server.use(
    http.get('*/api/hiring-requests/2', () =>
      HttpResponse.json({ data: { ...sampleRequest, jdUrl: null, jdText } }),
    ),
  )
  await renderDetails()
  expect(screen.getByText(jdText)).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'View PDF' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument()
})

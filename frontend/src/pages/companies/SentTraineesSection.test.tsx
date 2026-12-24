import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetHiringRequestMocks } from '../../mocks/hiringRequests'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'

beforeEach(() => resetHiringRequestMocks())

async function renderSent(userId = 9) {
  const browser = userEvent.setup()
  renderApp('/hiring-requests/3', userId)
  await screen.findByRole('heading', { name: 'Request information' })
  return browser
}

function row(name: string) {
  return within(screen.getByRole('article', { name }))
}

async function accept(browser: ReturnType<typeof userEvent.setup>, name: string) {
  await browser.click(row(name).getByRole('button', { name: /^Accepted$/ }))
  const confirm = row(name).getByRole('button', { name: 'Confirm acceptance' })
  expect(confirm).toBeDisabled()
  fireEvent.change(row(name).getByLabelText('Start date *'), { target: { value: '2026-12-24' } })
  await waitFor(() => expect(confirm).toBeEnabled())
  await browser.click(confirm)
}

describe('Sent trainees', () => {
  it('shows sent and already answered trainees and only allows unanswered rows to be edited', async () => {
    await renderSent()
    await screen.findByRole('article', { name: 'Trainee 1' })
    expect(row('Trainee 1').getByText('Accepted')).toBeInTheDocument()
    expect(row('Trainee 1').queryByRole('button')).not.toBeInTheDocument()
    expect(row('Trainee 2').getByRole('button', { name: /^Accepted$/ })).toBeEnabled()
    expect(row('Trainee 2').getByRole('button', { name: 'Not accepted' })).toBeEnabled()
  })

  it('accepts with a date and refreshes the placement status and accepted count', async () => {
    const browser = await renderSent()
    await screen.findByRole('article', { name: 'Trainee 2' })
    await accept(browser, 'Trainee 2')
    await waitFor(() =>
      expect(row('Trainee 2').getByText('Start date: Dec 24, 2026')).toBeInTheDocument(),
    )
    expect(row('Trainee 2').queryByRole('button')).not.toBeInTheDocument()
    expect(row('Trainee 2').getByText('Accepted')).toBeInTheDocument()
    const overview = screen.getByRole('heading', { name: 'Matching overview' }).closest('section')!
    expect(within(overview).getByText('Accepted').parentElement).toHaveTextContent('2')
  })

  it('rejects the remaining trainees and refreshes the automatically closed request', async () => {
    const browser = await renderSent()
    for (const name of ['Trainee 2', 'Trainee 3', 'Trainee 4']) {
      await screen.findByRole('article', { name })
      await browser.click(row(name).getByRole('button', { name: 'Not accepted' }))
      await waitFor(() => {
        expect(row(name).getByText('Not accepted')).toBeInTheDocument()
        expect(row(name).queryByRole('button')).not.toBeInTheDocument()
      })
    }
    await waitFor(() => expect(screen.getAllByText('Closed', { exact: true })).toHaveLength(2))
    expect(screen.queryByRole('button', { name: 'Close request' })).not.toBeInTheDocument()
  })

  it('shows an active placement conflict next to the affected trainee and still permits rejection', async () => {
    server.use(
      http.patch('*/api/matches/:id/answer', async ({ request }) => {
        const body = (await request.json()) as { answer: string }
        if (body.answer === 'Accepted')
          return HttpResponse.json(
            { error: 'This trainee already has an active placement.' },
            { status: 409 },
          )
        return HttpResponse.json({ error: 'Unexpected answer in this handler.' }, { status: 400 })
      }),
    )
    const browser = await renderSent()
    await screen.findByRole('article', { name: 'Trainee 2' })
    await accept(browser, 'Trainee 2')
    expect(
      await row('Trainee 2').findByText('This trainee already has an active placement.'),
    ).toBeInTheDocument()
    expect(row('Trainee 2').getByRole('button', { name: 'Not accepted' })).toBeEnabled()
    expect(
      row('Trainee 3').queryByText('This trainee already has an active placement.'),
    ).not.toBeInTheDocument()
    server.resetHandlers()
    await browser.click(row('Trainee 2').getByRole('button', { name: 'Not accepted' }))
    await waitFor(() => expect(row('Trainee 2').queryByRole('button')).not.toBeInTheDocument())
    expect(row('Trainee 2').getByText('Not accepted')).toBeInTheDocument()
  })

  it('does not expose officer-only answers to a lead trainer', async () => {
    await renderSent(3)
    expect(screen.queryByRole('region', { name: 'Sent trainees' })).not.toBeInTheDocument()
  })

  it('shows an empty state for a sent request with no sent matches', async () => {
    server.use(
      http.get('*/api/hiring-requests/3/sent-matches', () => HttpResponse.json({ data: [] })),
    )
    await renderSent()
    expect(await screen.findByText('No trainees have been sent yet.')).toBeInTheDocument()
  })

  it('shows a list error and can retry without leaving the detail page', async () => {
    server.use(
      http.get('*/api/hiring-requests/3/sent-matches', () =>
        HttpResponse.json({ error: 'Unable to load sent trainees.' }, { status: 400 }),
      ),
    )
    const browser = await renderSent()
    const section = within(screen.getByRole('region', { name: 'Sent trainees' }))
    expect(await section.findByText('Unable to load sent trainees.')).toBeInTheDocument()
    server.resetHandlers()
    await browser.click(section.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('article', { name: 'Trainee 2' })).toBeInTheDocument()
  })
})

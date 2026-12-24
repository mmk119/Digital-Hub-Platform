import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'
import type { TraineeHome } from './types'

const home: TraineeHome = {
  fullName: 'Jeneen Abou Laila',
  cohortName: 'Cohort 4',
  today: { status: 'Present', mode: 'Onsite' },
  rate: 90,
  minRate: 80,
  pendingAbsenceRequests: 1,
  placement: { stage: 'NotMatched', companyName: null },
}

function mockHome(overrides: Partial<TraineeHome>) {
  server.use(
    http.get('*/api/me/home', () => HttpResponse.json({ data: { ...home, ...overrides } })),
  )
}

async function openHome(userId = 12) {
  renderApp('/home', userId)
  await screen.findByRole('heading', { name: 'My attendance rate' })
}

function card(name: string) {
  return within(screen.getByRole('region', { name }))
}

describe('Trainee home', () => {
  it('shows the signed-in trainee greeting, attendance, rate, requests and placement', async () => {
    await openHome()
    expect(
      screen.getByRole('heading', { name: /Good (morning|afternoon|evening), Jeneen/ }),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Cohort 4').length).toBeGreaterThan(0)
    expect(card("Today's attendance").getByText('Present')).toBeInTheDocument()
    expect(card("Today's attendance").getByText('Onsite')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'My attendance rate' })).toHaveAttribute(
      'aria-valuenow',
      '90',
    )
    expect(card('My attendance rate').getByText('80% minimum')).toBeInTheDocument()
    expect(card('Pending absence requests').getByText('1')).toBeInTheDocument()
    expect(
      card('Pending absence requests').getByRole('link', { name: 'My attendance' }),
    ).toHaveAttribute('href', '/my-attendance')
    expect(card('Placement status').getByText('Not matched yet')).toBeInTheDocument()
  })

  it('shows Bilal at 44.4% with a red bar and warning', async () => {
    await openHome(24)
    expect(screen.getByRole('heading', { name: /Bilal/ })).toBeInTheDocument()
    const progress = screen.getByRole('progressbar', { name: 'My attendance rate' })
    expect(progress).toHaveAttribute('aria-valuenow', '44.4')
    expect(progress.firstElementChild).toHaveClass('bg-danger')
    expect(
      card('My attendance rate').getByText('Your attendance is below the minimum of 80%.'),
    ).toBeInTheDocument()
    expect(card("Today's attendance").getByText('Not taken yet')).toBeInTheDocument()
  })

  it('uses the API minimum instead of a fixed threshold', async () => {
    mockHome({ rate: 85, minRate: 90 })
    await openHome()
    expect(card('My attendance rate').getByText('90% minimum')).toBeInTheDocument()
    expect(screen.getByRole('progressbar').firstElementChild).toHaveClass('bg-danger')
  })

  it('does not treat missing attendance as zero percent', async () => {
    mockHome({ rate: null, today: null, cohortName: null, pendingAbsenceRequests: 0 })
    await openHome()
    expect(screen.getByText('No cohort assigned yet')).toBeInTheDocument()
    expect(card('My attendance rate').getByText('No data yet')).toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(
      card('Pending absence requests').getByText('No pending absence requests.'),
    ).toBeInTheDocument()
  })

  it.each([
    ['Matched', 'Matched, waiting'],
    ['Working', 'Working now'],
    ['Finished', 'Placement finished'],
  ] as const)('shows the %s placement stage and company', async (stage, label) => {
    mockHome({ placement: { stage, companyName: 'Cedar Code Studio' } })
    await openHome()
    expect(card('Placement status').getByText(label)).toBeInTheDocument()
    expect(card('Placement status').getByText('Cedar Code Studio')).toBeInTheDocument()
  })

  it('shows a loading state before the home response arrives', async () => {
    server.use(
      http.get('*/api/me/home', async () => {
        await delay(500)
        return HttpResponse.json({ data: home })
      }),
    )
    renderApp('/home', 12)
    expect(await screen.findByRole('status', { name: 'Loading trainee home' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'My attendance rate' })).toBeInTheDocument()
  })

  it('shows an error and allows retrying the home request', async () => {
    let attempts = 0
    server.use(
      http.get('*/api/me/home', () => {
        attempts += 1
        return attempts === 1
          ? HttpResponse.json({ error: 'Private database error' }, { status: 500 })
          : HttpResponse.json({ data: home })
      }),
    )
    const browser = userEvent.setup()
    renderApp('/home', 12)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("We couldn't load your home")
    expect(alert).not.toHaveTextContent('Private database error')
    await browser.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'My attendance rate' })).toBeInTheDocument()
    expect(attempts).toBe(2)
  })
})

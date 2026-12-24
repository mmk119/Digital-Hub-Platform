import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'
import type { Stipend } from './types'

const example: Stipend = {
  month: '2026-12',
  total: 13.39,
  fullDays: 1,
  lateDays: 1,
  absentDays: 0,
  excusedDays: 0,
  partial: false,
  days: [
    { date: '2026-12-01', status: 'Present', arrivalTime: null, amount: 7.5 },
    { date: '2026-12-02', status: 'Late', arrivalTime: '10:30', amount: 5.89 },
  ],
}
const empty: Stipend = {
  month: '2025-01',
  total: 0,
  fullDays: 0,
  lateDays: 0,
  absentDays: 0,
  excusedDays: 0,
  partial: false,
  days: [],
}

async function stipend() {
  return within(await screen.findByRole('region', { name: 'Monthly stipend' }))
}

describe('Monthly stipend', () => {
  it('shows the API total and late earnings on the signed-in trainee home', async () => {
    server.use(http.get('*/api/me/stipend', () => HttpResponse.json({ data: example })))
    renderApp('/home', 12)
    const card = await stipend()
    expect(await card.findByText('$13.39')).toBeInTheDocument()
    expect(card.getByRole('heading', { name: 'Earned in December 2026' })).toBeInTheDocument()
    expect(card.getByText('1 full day, 1 late day ($5.89)')).toBeInTheDocument()
    expect(card.queryByLabelText('Stipend month')).not.toBeInTheDocument()
    // The title already names the month, so it isn't repeated under the total
    expect(card.queryByText('December 2026')).not.toBeInTheDocument()
  })

  it('leaves out the late amount when there are no late days', async () => {
    const onTime: Stipend = { ...example, total: 7.5, lateDays: 0, days: [example.days[0]] }
    server.use(http.get('*/api/me/stipend', () => HttpResponse.json({ data: onTime })))
    renderApp('/home', 12)
    const card = await stipend()
    expect(await card.findByText('1 full day, 0 late days')).toBeInTheDocument()
    expect(card.queryByText(/\(\$0\.00\)/)).not.toBeInTheDocument()
  })

  it("tells a trainer when another cohort's days are left out", async () => {
    const id = { current: 0 }
    server.use(
      http.get('*/api/trainees/:id/stipend', ({ params }) => {
        id.current = Number(params.id)
        return HttpResponse.json({ data: { ...example, partial: true } })
      }),
    )
    renderApp('/trainees/12', 3)
    const card = await stipend()
    expect(
      await card.findByText(/Only the days in your cohorts\. This trainee also has days/),
    ).toBeInTheDocument()
    expect(id.current).toBe(12)
  })

  it('shows zero rather than a misleading error when no days are recorded', async () => {
    server.use(http.get('*/api/me/stipend', () => HttpResponse.json({ data: empty })))
    renderApp('/home', 12)
    const card = await stipend()
    expect(await card.findByText('$0.00')).toBeInTheDocument()
    expect(card.getByText('No attendance recorded for this month.')).toBeInTheDocument()
  })

  it('shows loading, then the stipend without blocking other home cards', async () => {
    server.use(
      http.get('*/api/me/stipend', async () => {
        await delay(500)
        return HttpResponse.json({ data: example })
      }),
    )
    renderApp('/home', 12)
    const card = await stipend()
    expect(card.getByRole('status', { name: 'Loading stipend' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'My attendance rate' })).toBeInTheDocument()
    expect(await card.findByText('$13.39')).toBeInTheDocument()
  })

  it('retries the stipend independently after a server error', async () => {
    let attempts = 0
    server.use(
      http.get('*/api/me/stipend', () =>
        ++attempts === 1
          ? HttpResponse.json({ error: 'Database unavailable' }, { status: 500 })
          : HttpResponse.json({ data: example }),
      ),
    )
    const browser = userEvent.setup()
    renderApp('/home', 12)
    const card = await stipend()
    const alert = await card.findByRole('alert')
    expect(alert).toHaveTextContent("We couldn't load the stipend")
    await browser.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await card.findByText('$13.39')).toBeInTheDocument()
    expect(attempts).toBe(2)
  })

  it.each([1, 2, 4])('staff user %i can select a past month for the trainee', async (userId) => {
    const months: string[] = []
    server.use(
      http.get('*/api/trainees/12/stipend', ({ request }) => {
        const month = new URL(request.url).searchParams.get('month') ?? ''
        months.push(month)
        return HttpResponse.json({ data: month === empty.month ? empty : { ...example, month } })
      }),
    )
    renderApp('/trainees/12', userId)
    const card = await stipend()
    expect(await card.findByText('$13.39')).toBeInTheDocument()
    fireEvent.change(card.getByLabelText('Stipend month'), { target: { value: empty.month } })
    expect(await card.findByText('$0.00')).toBeInTheDocument()
    expect(months.at(-1)).toBe(empty.month)
  })
})

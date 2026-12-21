import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { failNextMatchingRun } from '../../mocks/matching'
import { renderApp } from '../../test/renderApp'

const DIRECTOR = 1
const RIM = 3

async function listItems() {
  const section = await screen.findByRole('region', { name: 'Ranked trainees' })
  return within(section).queryAllByRole('listitem', { name: /^\d+\. / })
}

describe('AI matching page', () => {
  it('lists only the requests that can be matched', async () => {
    renderApp('/matching', RIM)

    expect(
      await screen.findByRole('heading', { name: 'Hiring requests to match' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('link', {
        name: 'Start matching for Phoenician Pay, Backend developer',
      }),
    ).toHaveAttribute('href', '/matching/2')
    expect(
      screen.getByRole('link', { name: 'Open the list for Phoenician Pay, Full stack developer' }),
    ).toHaveAttribute('href', '/matching/4')
    // Sent, Closed and Cancelled requests are not here
    expect(screen.queryByText('Tyre Tech Labs')).not.toBeInTheDocument()
    expect(screen.queryByText('Cedar Code Studio')).not.toBeInTheDocument()
  })

  it('runs AI matching on an Open request and shows the ranked list with the reasons', async () => {
    const user = userEvent.setup()
    renderApp('/matching/2', RIM)

    expect(
      await screen.findByRole('heading', { name: 'Phoenician Pay: Backend developer' }),
    ).toBeInTheDocument()
    expect(screen.getByText('No suggestions yet')).toBeInTheDocument()
    expect(
      screen.getByText('Names and contact details are never sent to the AI.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open the JD (PDF)' })).toHaveAttribute(
      'href',
      '/api/hiring-requests/2/jd',
    )

    await user.click(screen.getByRole('button', { name: 'Run AI matching' }))
    expect(
      await screen.findByRole('button', { name: 'Reading the job description and profiles' }),
    ).toBeDisabled()

    expect(
      await screen.findByText(
        'The AI scored 6 trainees and suggests the best 6. Check the list before sending it.',
      ),
    ).toBeInTheDocument()

    const items = await listItems()
    expect(items.map((item) => item.getAttribute('aria-label'))).toEqual([
      '1. Rana Khalil',
      '2. Maya Hamdan',
      '3. Bilal Odeh',
      '4. Samer Khoury',
      '5. Omar Saleh',
      '6. Rasha Hijazi',
    ])

    const rana = items[0]
    expect(within(rana).getByText('Never sent to a company')).toBeInTheDocument()
    expect(within(rana).getByText('React, Node.js and PostgreSQL fit the JD.')).toBeInTheDocument()
    expect(within(rana).getByText(/92/)).toBeInTheDocument()

    expect(within(items[2]).getByText(/Attendance 40%.*under the 80% minimum/)).toBeInTheDocument()
    expect(within(items[3]).getByText('Sent to a company before, not accepted')).toBeInTheDocument()
    expect(within(items[5]).getByText("Waiting for Tyre Tech Labs's answer")).toBeInTheDocument()

    expect(screen.getByText('6 suggested, 4 needed')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Run AI matching again' })).toBeInTheDocument()
  })

  it('asks before running again, and keeps the trainees the lead added', async () => {
    const user = userEvent.setup()
    renderApp('/matching/4', DIRECTOR)

    expect(await listItems()).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: 'Run AI matching again' }))

    const dialog = await screen.findByRole('alertdialog', { name: 'Run AI matching again?' })
    await user.click(within(dialog).getByRole('button', { name: 'Keep this list' }))
    expect(await listItems()).toHaveLength(3)

    await user.click(screen.getByRole('button', { name: 'Run AI matching again' }))
    await user.click(
      within(await screen.findByRole('alertdialog', { name: 'Run AI matching again?' })).getByRole(
        'button',
        { name: 'Run again' },
      ),
    )

    // Needs 2: the best 4 are saved, and Lina, added by the lead, stays
    await screen.findByText(/The AI scored 6 trainees and suggests the best 4/)
    const items = await listItems()
    expect(items).toHaveLength(5)
    const lina = items.at(-1)!
    expect(lina).toHaveAccessibleName('5. Lina Haddad')
    expect(within(lina).getByText('Added by lead')).toBeInTheDocument()
    expect(within(lina).getByText('No score')).toBeInTheDocument()
  })

  it('says when the AI did not answer and the rules made the list', async () => {
    const user = userEvent.setup()
    failNextMatchingRun()
    renderApp('/matching/2', RIM)

    await user.click(await screen.findByRole('button', { name: 'Run AI matching' }))

    expect(
      await screen.findByText("The AI didn't answer, so this list uses the matching rules only."),
    ).toBeInTheDocument()
    expect(
      within((await listItems())[0]).getByText('Rules only: React and Node.js are in the JD.'),
    ).toBeInTheDocument()
  })

  it('shows a sent list read only, without the run button', async () => {
    renderApp('/matching/3', RIM)

    expect(
      await screen.findByText("This list was sent to Tyre Tech Labs, so it can't change."),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Run AI matching/ })).not.toBeInTheDocument()
    expect(screen.getByText('2 sent, 3 needed')).toBeInTheDocument()
    const items = await listItems()
    expect(within(items[0]).getByText('Sent')).toBeInTheDocument()
    expect(within(items[0]).getByText('Sent on Dec 13, 2026')).toBeInTheDocument()
  })

  it('shows not found for a request that does not exist', async () => {
    renderApp('/matching/999', RIM)
    expect(await screen.findByText('Hiring request not found.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { failNextMatchingRun } from '../../mocks/matching'
import { setMockMinRate } from '../../mocks/settings'
import { renderApp } from '../../test/renderApp'

const DIRECTOR = 1
const RIM = 3

async function listItems() {
  const section = await screen.findByRole('region', { name: 'Ranked trainees' })
  return within(section).queryAllByRole('listitem', { name: /^\d+\. / })
}

describe('AI matching page', () => {
  it('warns about attendance with the minimum the list sent, not a fixed 80', async () => {
    setMockMinRate(96)
    renderApp('/matching/4', DIRECTOR)
    await screen.findByRole('heading', { name: 'Phoenician Pay: Full stack developer' })
    const items = await listItems()
    const card = items.find((item) => item.getAttribute('aria-label')?.endsWith('Mohammad Kassem'))!
    // 95% passes 80 but not 96
    expect(within(card).getByText('95%, under the 96% minimum')).toBeInTheDocument()
  })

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
    expect(within(rana).getByText('Strong fit')).toBeInTheDocument()
    expect(within(rana).getByText('Scored by AI')).toBeInTheDocument()
    // The JD skills come first and are marked for screen readers too
    const skills = within(within(rana).getByRole('list', { name: 'Skills' })).getAllByRole(
      'listitem',
    )
    expect(skills.map((chip) => chip.textContent)).toEqual([
      'React, in the JD',
      'Node.js, in the JD',
      'PostgreSQL, in the JD',
      'Git',
      'Tailwind',
    ])
    // Omar has 8 skills: the top 5 for this role show, the rest are counted
    expect(within(items[4]).getByText('+3 more')).toBeInTheDocument()
    expect(within(items[4]).getByText('Weak fit')).toBeInTheDocument()

    expect(within(items[2]).getByText('40%, under the 80% minimum')).toBeInTheDocument()
    expect(within(items[3]).getByText('Sent to a company before, not accepted')).toBeInTheDocument()
    expect(within(items[5]).getByText("Waiting for Tyre Tech Labs's answer")).toBeInTheDocument()

    // The bottom bar counts the selected trainees against the places
    expect(screen.getByText('6 selected')).toBeInTheDocument()
    expect(screen.getByText(', 4 needed')).toBeInTheDocument()
    expect(screen.getByText("2 backups in case one isn't accepted.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Run AI matching again' })).toBeInTheDocument()

    // The 4 places first, then the 2 spares, with the ranks going on
    const top = screen.getByRole('region', { name: 'Top picks' })
    const backups = screen.getByRole('region', { name: 'Backups' })
    expect(within(top).getAllByRole('listitem', { name: /^\d+\. / })).toHaveLength(4)
    expect(
      within(backups)
        .getAllByRole('listitem', { name: /^\d+\. / })
        .map((item) => item.getAttribute('aria-label')),
    ).toEqual(['5. Omar Saleh', '6. Rasha Hijazi'])

    // The panel lists the JD skills the trainees have, and marks them in the JD
    const panel = screen.getByRole('complementary', { name: 'Job description' })
    expect(within(panel).getByText('React', { selector: 'li' })).toHaveTextContent(
      'React · 5 trainees on the list',
    )
    expect(within(panel).getAllByText('PostgreSQL', { selector: 'mark' })).toHaveLength(1)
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
    const first = (await listItems())[0]
    expect(within(first).getByText('React and Node.js are in the JD.')).toBeInTheDocument()
    expect(within(first).getByText('Scored by rules')).toBeInTheDocument()
    expect(within(first).queryByText(/Rules only/)).not.toBeInTheDocument()
  })

  it('shows a sent list read only, without the run button', async () => {
    renderApp('/matching/3', RIM)

    expect(
      await screen.findByText(
        "This list was sent to the employment officer for Tyre Tech Labs, so it can't change.",
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Run AI matching/ })).not.toBeInTheDocument()
    expect(screen.getByText('2 sent, 3 needed')).toBeInTheDocument()
    const items = await listItems()
    expect(within(items[0]).getByText('Sent on Dec 13, 2026')).toBeInTheDocument()
    // "Sent on" says it already, so there is no second Sent pill
    expect(within(items[0]).queryByText('Sent', { exact: true })).not.toBeInTheDocument()

    // The removed trainee is kept apart from what the company received
    const sentList = screen.getByRole('region', { name: 'Sent list' })
    expect(within(sentList).getAllByRole('listitem', { name: /^\d+\. / })).toHaveLength(2)
    const removed = screen.getByRole('region', { name: 'Removed' })
    expect(within(removed).getByRole('listitem', { name: '3. Nour Awad' })).toBeInTheDocument()
  })

  it('shows not found for a request that does not exist', async () => {
    renderApp('/matching/999', RIM)
    expect(await screen.findByText('Hiring request not found.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

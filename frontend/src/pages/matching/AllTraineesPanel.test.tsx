// SCRUM-102: the All trainees panel lists everyone the lead can add, with filters, and adds from there.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { addToMockListElsewhere, sendMockList } from '../../mocks/matching'
import { server } from '../../mocks/server'
import { setMockMinRate } from '../../mocks/settings'
import { renderApp } from '../../test/renderApp'
import { cohortLabel, filterQuery, hasFilters, NO_FILTERS } from './matchingTypes'

const RIM = 3

async function openPanel() {
  const user = userEvent.setup()
  renderApp('/matching/4', RIM)
  await screen.findByRole('heading', { name: 'Phoenician Pay: Full stack developer' })
  await user.click(screen.getByRole('button', { name: 'Browse all trainees' }))
  const panel = await screen.findByRole('dialog', { name: 'All trainees' })
  await within(panel).findByText('11 trainees can be added')
  return { user, panel }
}

function rowNames(panel: HTMLElement): string[] {
  return within(panel)
    .queryAllByRole('button', { name: /^Add .+ to the list$/ })
    .map((button) => button.getAttribute('aria-label')!.replace(/^Add (.+) to the list$/, '$1'))
}

describe('All trainees panel', () => {
  it('filters by cohort and skill, adds a trainee, and moves the focus to the next one', async () => {
    const { user, panel } = await openPanel()

    // Best first, and nobody already on the list
    expect(rowNames(panel)[0]).toBe('Rana Khalil')
    expect(rowNames(panel)).not.toContain('Lina Haddad')
    const cohort = within(panel).getByRole('combobox', { name: 'Cohort' })
    expect(
      within(cohort)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['All cohorts', 'Cohort 4, Full stack (10)', 'Cohort 3, Full stack (1)'])

    await user.selectOptions(cohort, 'Cohort 4, Full stack (10)')
    await user.type(within(panel).getByRole('textbox', { name: 'Skill' }), 'react')
    // The skill waits 250 ms after typing
    await waitFor(() => expect(rowNames(panel)).not.toContain('Karim Nassar'))
    expect(within(panel).getByText(/ of 11 trainees match/)).toBeInTheDocument()
    const names = rowNames(panel)
    expect(names).toContain('Hiba Mansour')
    expect(names).not.toContain('Karim Nassar')
    expect(names).not.toContain('Tala Fares')

    const next = names[names.indexOf('Hiba Mansour') + 1]!
    await user.click(within(panel).getByRole('button', { name: 'Add Hiba Mansour to the list' }))

    expect(await within(panel).findByText('Added Hiba Mansour to the list.')).toBeInTheDocument()
    await waitFor(() => expect(rowNames(panel)).not.toContain('Hiba Mansour'))
    expect(within(panel).getByRole('button', { name: `Add ${next} to the list` })).toHaveFocus()
    // The cohort choices never shrink with the filters, only with the list
    expect(
      await within(cohort).findByRole('option', { name: 'Cohort 4, Full stack (9)' }),
    ).toBeInTheDocument()

    await user.click(within(panel).getByRole('button', { name: 'Close All trainees' }))
    expect(screen.queryByRole('dialog', { name: 'All trainees' })).not.toBeInTheDocument()
    const card = screen.getByRole('listitem', { name: '4. Hiba Mansour' })
    expect(within(card).getByText('Added by lead')).toBeInTheDocument()
    // The focus goes back to the button that opened the panel
    expect(screen.getByRole('button', { name: 'Browse all trainees' })).toHaveFocus()
  })

  it('uses the minimum from Settings for the attendance filter', async () => {
    setMockMinRate(90)
    const { user, panel } = await openPanel()

    const box = within(panel).getByRole('checkbox', { name: '90% attendance or more' })
    expect(rowNames(panel)).toContain('Karim Nassar')
    // 88% passes 80 but is flagged under 90
    expect(within(panel).getByText('88% attendance')).toHaveClass('text-danger')
    await user.click(box)
    // 88% passes 80 but not 90
    await waitFor(() => expect(rowNames(panel)).not.toContain('Karim Nassar'))
    expect(rowNames(panel)).toContain('Hiba Mansour')
  })

  it('keeps 80% attendance or more, and only those never sent, then clears the filters', async () => {
    const { user, panel } = await openPanel()

    await user.click(within(panel).getByRole('checkbox', { name: '80% attendance or more' }))
    await waitFor(() => expect(rowNames(panel)).not.toContain('Bilal Odeh'))
    // 74% is under the line, and no attendance yet isn't 80% either
    expect(rowNames(panel)).not.toContain('Sara Itani')
    expect(rowNames(panel)).not.toContain('Tala Fares')
    expect(rowNames(panel)).toContain('Samer Khoury')

    await user.click(within(panel).getByRole('checkbox', { name: 'Never sent to a company' }))
    await waitFor(() => expect(rowNames(panel)).not.toContain('Samer Khoury'))
    expect(rowNames(panel)).not.toContain('Rasha Hijazi')
    expect(rowNames(panel)).not.toContain('Rami Daher')
    expect(rowNames(panel)).toContain('Hiba Mansour')

    await user.click(within(panel).getByRole('button', { name: 'Clear filters' }))
    expect(await within(panel).findByText('11 trainees can be added')).toBeInTheDocument()
    expect(
      within(panel).getByRole('checkbox', { name: 'Never sent to a company' }),
    ).not.toBeChecked()
  })

  it('finds by name or skill in one box, and says when nobody matches', async () => {
    const { user, panel } = await openPanel()

    const search = within(panel).getByRole('searchbox', { name: 'Name or skill' })
    await user.type(search, 'django')
    await waitFor(() => expect(rowNames(panel)).toEqual(['Omar Saleh', 'Karim Nassar']))

    await user.clear(search)
    await user.type(search, 'cobol')
    expect(await within(panel).findByText('No trainees match these filters')).toBeInTheDocument()
    await user.click(within(panel).getAllByRole('button', { name: 'Clear filters' }).at(-1)!)
    expect(await within(panel).findByText('11 trainees can be added')).toBeInTheDocument()
    expect(search).toHaveValue('')
  })

  it('shows the error from the server, and the real list after a clash', async () => {
    const { user, panel } = await openPanel()

    // Another lead added Hiba while the panel was open
    addToMockListElsewhere(4, 201)
    const names = rowNames(panel)
    const next = names[names.indexOf('Hiba Mansour') + 1]!
    await user.click(within(panel).getByRole('button', { name: 'Add Hiba Mansour to the list' }))

    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      'This trainee is already on the list.',
    )
    await waitFor(() => expect(rowNames(panel)).not.toContain('Hiba Mansour'))
    expect(screen.getByRole('listitem', { name: /\d\. Hiba Mansour/ })).toBeInTheDocument()
    // Her row went with the focus on it: the focus moved on to the next one
    await waitFor(() =>
      expect(within(panel).getByRole('button', { name: `Add ${next} to the list` })).toHaveFocus(),
    )
  })

  it('keeps the filters after closing the panel to look at the list', async () => {
    const { user, panel } = await openPanel()

    await user.type(within(panel).getByRole('textbox', { name: 'Skill' }), 'django')
    await user.click(within(panel).getByRole('checkbox', { name: 'Never sent to a company' }))
    await waitFor(() => expect(rowNames(panel)).toEqual(['Omar Saleh', 'Karim Nassar']))
    await user.click(within(panel).getByRole('button', { name: 'Close All trainees' }))

    await user.click(screen.getByRole('button', { name: 'Browse all trainees' }))
    const again = await screen.findByRole('dialog', { name: 'All trainees' })
    expect(within(again).getByRole('textbox', { name: 'Skill' })).toHaveValue('django')
    expect(within(again).getByRole('checkbox', { name: 'Never sent to a company' })).toBeChecked()
    await waitFor(() => expect(rowNames(again)).toEqual(['Omar Saleh', 'Karim Nassar']))
  })

  it('closes when the list was sent meanwhile, and puts the focus on the title', async () => {
    const { user, panel } = await openPanel()

    sendMockList(4)
    await user.click(within(panel).getByRole('button', { name: 'Add Hiba Mansour to the list' }))

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'All trainees' })).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      "This list was already sent, so it can't change.",
    )
    expect(
      screen.getByRole('heading', { name: 'Phoenician Pay: Full stack developer' }),
    ).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Browse all trainees' })).not.toBeInTheDocument()
  })

  it('says when the trainees could not load, and loads again on retry', async () => {
    let calls = 0
    server.use(
      http.get('*/api/hiring-requests/:id/trainees', () => {
        calls += 1
        return calls === 1
          ? HttpResponse.json({ error: 'Server down.' }, { status: 500 })
          : undefined
      }),
    )
    const user = userEvent.setup()
    renderApp('/matching/4', RIM)
    await screen.findByRole('heading', { name: 'Phoenician Pay: Full stack developer' })
    await user.click(screen.getByRole('button', { name: 'Browse all trainees' }))
    const panel = await screen.findByRole('dialog', { name: 'All trainees' })

    expect(
      await within(panel).findByText('Something went wrong on our side. Try again in a moment.'),
    ).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Try again' }))
    expect(await within(panel).findByText('11 trainees can be added')).toBeInTheDocument()
  })

  it('says when everyone who can be matched is already on the list', async () => {
    server.use(
      http.get('*/api/hiring-requests/:id/trainees', () =>
        HttpResponse.json({ data: { trainees: [], total: 0, matchable: 0, cohorts: [] } }),
      ),
    )
    const user = userEvent.setup()
    renderApp('/matching/4', RIM)
    await screen.findByRole('heading', { name: 'Phoenician Pay: Full stack developer' })
    await user.click(screen.getByRole('button', { name: 'Browse all trainees' }))

    expect(
      await screen.findByText('Everyone who can be matched is on the list'),
    ).toBeInTheDocument()
  })
})

describe('All trainees filters', () => {
  it('sends only the filters that are set, with the attendance line at the minimum the list sent', () => {
    expect(hasFilters(NO_FILTERS)).toBe(false)
    expect(hasFilters({ ...NO_FILTERS, search: '  ' })).toBe(false)
    expect(hasFilters({ ...NO_FILTERS, neverSent: true })).toBe(true)
    expect(
      filterQuery(
        {
          search: ' Bilal ',
          cohortId: '4',
          skill: ' React ',
          goodAttendance: true,
          neverSent: true,
        },
        200,
        80,
      ),
    ).toEqual({
      search: 'Bilal',
      cohortId: '4',
      skill: 'React',
      minAttendance: 80,
      neverSent: 'true',
      limit: 200,
    })
    expect(filterQuery(NO_FILTERS, 200, 80)).toMatchObject({
      minAttendance: undefined,
      neverSent: undefined,
    })
    // Another minimum in Settings moves the line; a rate with a decimal never lets 89.5 pass 90
    expect(filterQuery({ ...NO_FILTERS, goodAttendance: true }, 200, 90)).toMatchObject({
      minAttendance: 90,
    })
    expect(filterQuery({ ...NO_FILTERS, goodAttendance: true }, 200, 82.5)).toMatchObject({
      minAttendance: 83,
    })
    expect(cohortLabel({ cohortId: 9, cohortNumber: null, trackName: null, trainees: 1 })).toBe(
      'Cohort ? (1)',
    )
  })
})

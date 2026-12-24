import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { failNextSearch } from '../mocks/search'
import { server } from '../mocks/server'
import { renderApp } from '../test/renderApp'

// Counts the calls to /api/search, to check the box waits and only sends the last text
let searches: string[] = []
function countSearches({ request }: { request: Request }) {
  const url = new URL(request.url)
  if (url.pathname.endsWith('/api/search')) searches.push(url.searchParams.get('q') ?? '')
}
beforeEach(() => {
  searches = []
  server.events.on('request:start', countSearches)
})
afterEach(() => {
  server.events.removeListener('request:start', countSearches)
})

async function openAs(path: string, userId: number, heading: string) {
  const view = renderApp(path, userId)
  await screen.findByRole('heading', { level: 1, name: heading })
  return { ...view, box: screen.getByRole('combobox', { name: 'Quick search' }) }
}

describe('top bar search', () => {
  it('opens a page from the menu with Enter', async () => {
    const user = userEvent.setup()
    const { router, box } = await openAs('/overview', 1, 'Overview')

    await user.type(box, 'placem{Enter}')
    expect(router.state.location.pathname).toBe('/placements')
    expect(box).toHaveValue('')
  })

  it('finds Bilal Odeh with "bil" and opens his profile with the arrow keys', async () => {
    const user = userEvent.setup()
    const { router, box } = await openAs('/overview', 1, 'Overview')

    await user.type(box, 'bil')
    const option = await screen.findByRole('option', { name: /Bilal Odeh/ })
    expect(option).toHaveTextContent('Cohort 4, Full stack')
    expect(screen.getByRole('group', { name: 'Trainees' })).toBeInTheDocument()
    expect(screen.getByText('1 result')).toBeInTheDocument()

    await user.keyboard('{ArrowDown}')
    expect(box).toHaveAttribute('aria-activedescendant', option.id)
    expect(option).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{Enter}')
    expect(router.state.location.pathname).toBe('/trainees/24')
  })

  it('waits for the typing to stop and sends only the last text', async () => {
    const user = userEvent.setup()
    const { box } = await openAs('/overview', 1, 'Overview')

    await user.type(box, 'bilal')
    await screen.findByRole('option', { name: /Bilal Odeh/ })
    expect(searches).toEqual(['bilal'])
  })

  it('shows companies and hiring requests in their own groups', async () => {
    const user = userEvent.setup()
    const { router, box } = await openAs('/overview', 1, 'Overview')

    await user.type(box, 'phoe')
    const companies = await screen.findByRole('group', { name: 'Companies' })
    const requests = screen.getByRole('group', { name: 'Hiring requests' })
    expect(within(requests).getByRole('option')).toHaveTextContent(
      'Junior backend developerPhoenician Pay, closed',
    )

    await user.click(within(companies).getByRole('option', { name: /Phoenician Pay/ }))
    expect(router.state.location.pathname).toBe('/companies/3')
  })

  it('finds a cohort by its number', async () => {
    const user = userEvent.setup()
    const { box } = await openAs('/overview', 1, 'Overview')

    await user.type(box, 'cohort 4')
    expect(await screen.findByRole('option', { name: /Cohort 4/ })).toHaveTextContent(
      'Full stack, in training',
    )
  })

  it('gives a trainer only their own cohorts, and no hiring requests when not a lead', async () => {
    const user = userEvent.setup()
    const { box } = await openAs('/attendance', 4, 'Take attendance')

    await user.type(box, 'ziad')
    expect(
      await screen.findByText('No results for "ziad"', { selector: 'p[aria-live]' }),
    ).toBeInTheDocument()

    await user.clear(box)
    await user.type(box, 'junior')
    await waitFor(() =>
      expect(
        screen.getByText('No results for "junior"', { selector: 'p[aria-live]' }),
      ).toBeInTheDocument(),
    )
    expect(searches).toContain('junior')
  })

  it('gives the employment officer no trainees', async () => {
    const user = userEvent.setup()
    const { box } = await openAs('/hiring-requests', 9, 'Hiring requests')

    await user.type(box, 'bil')
    expect(
      await screen.findByText('No results for "bil"', { selector: 'p[aria-live]' }),
    ).toBeInTheDocument()
    const list = screen.getByRole('listbox', { name: 'Search results', hidden: true })
    expect(within(list).queryByRole('option', { hidden: true })).not.toBeInTheDocument()
  })

  it('only finds pages for a trainee, without calling the search API', async () => {
    const user = userEvent.setup()
    const { router, box } = await openAs('/home', 12, 'Home')

    expect(box).toHaveAttribute('placeholder', 'Go to a page, ex: My profile')
    await user.type(box, 'prof')
    expect(screen.getByRole('option', { name: /My profile/ })).toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(router.state.location.pathname).toBe('/my-profile')
    expect(searches).toEqual([])
  })

  it('says when the search fails, and pages still work', async () => {
    const user = userEvent.setup()
    failNextSearch()
    const { box } = await openAs('/overview', 1, 'Overview')

    await user.type(box, 'coh')
    expect(
      await screen.findByText("Search isn't working right now. Pages still work."),
    ).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Cohorts/ })).toBeInTheDocument()
  })

  it('closes with Escape, then clears with a second Escape', async () => {
    const user = userEvent.setup()
    const { box } = await openAs('/overview', 1, 'Overview')

    await user.type(box, 'staff')
    expect(box).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Escape}')
    expect(box).toHaveAttribute('aria-expanded', 'false')
    expect(box).toHaveValue('staff')
    await user.keyboard('{Escape}')
    expect(box).toHaveValue('')
  })

  it('lives in the menu on phones, and the menu closes after picking a result', async () => {
    const user = userEvent.setup()
    const { router } = await openAs('/overview', 1, 'Overview')

    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    const menu = screen.getByRole('dialog', { name: 'Menu' })
    await user.type(within(menu).getByRole('combobox', { name: 'Quick search' }), 'bil')
    await user.click(await within(menu).findByRole('option', { name: /Bilal Odeh/ }))

    expect(router.state.location.pathname).toBe('/trainees/24')
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
  })
})

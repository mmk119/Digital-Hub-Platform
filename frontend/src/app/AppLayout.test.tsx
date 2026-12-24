import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/renderApp'

function menuItems() {
  const nav = screen.getAllByRole('navigation', { name: 'Main menu' })[0]
  return within(nav)
    .getAllByRole('link')
    .map((link) => link.textContent)
}

describe('app shell', () => {
  it('sends each role from "/" to its start page', async () => {
    const cases: [number, string][] = [
      [1, '/overview'],
      [3, '/attendance'],
      [9, '/hiring-requests'],
      [12, '/home'],
    ]

    for (const [userId, path] of cases) {
      const { router, unmount } = renderApp('/', userId)
      // Waits for the move: the layout shows a title for a moment before it leaves "/"
      await waitFor(() => expect(router.state.location.pathname).toBe(path))
      unmount()
    }
  })

  it('shows the director the full menu', async () => {
    renderApp('/overview', 1)
    await screen.findByRole('heading', { level: 1, name: 'Overview' })
    expect(menuItems()).toEqual([
      'Overview',
      'Cohorts',
      'Trainees',
      'Staff accounts',
      'Attendance register',
      'Absence requests',
      'Holidays',
      'Companies',
      'Hiring requests',
      'AI matching',
      'Placements',
    ])
  })

  it('shows AI matching to a lead trainer only', async () => {
    const lead = renderApp('/attendance', 3)
    await screen.findByRole('heading', { level: 1, name: 'Take attendance' })
    expect(menuItems()).toContain('AI matching')
    lead.unmount()

    renderApp('/attendance', 4)
    await screen.findByRole('heading', { level: 1, name: 'Take attendance' })
    expect(menuItems()).not.toContain('AI matching')
  })

  it('shows Trainees to a trainer, but not to the employment officer or a trainee', async () => {
    const trainer = renderApp('/attendance', 4)
    await screen.findByRole('heading', { level: 1, name: 'Take attendance' })
    expect(menuItems()).toContain('Trainees')
    trainer.unmount()

    const officer = renderApp('/hiring-requests', 9)
    await screen.findByRole('heading', { level: 1, name: 'Hiring requests' })
    expect(menuItems()).not.toContain('Trainees')
    officer.unmount()

    renderApp('/trainees', 12)
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument()
  })

  it('shows a trainee only their own pages', async () => {
    renderApp('/home', 12)
    await screen.findByRole('heading', { level: 1, name: 'Home' })
    expect(menuItems()).toEqual(['Home', 'My attendance', 'My profile'])
  })

  it('blocks a page the role can not open', async () => {
    renderApp('/staff', 12)
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to your start page' })).toHaveAttribute(
      'href',
      '/home',
    )
  })

  it('blocks AI matching for a trainer who is not lead', async () => {
    renderApp('/matching', 4)
    expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument()
  })

  it('shows a clear page for an unknown address', async () => {
    renderApp('/nope', 1)
    expect(await screen.findByText("We couldn't find this page")).toBeInTheDocument()
  })

  it('signs out to the sign in page', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/overview', 1)
    await screen.findByRole('heading', { level: 1, name: 'Overview' })

    await user.click(screen.getAllByRole('button', { name: 'Sign out' })[0])

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/sign-in')
  })

  it('shows the role under the name, and lead trainer for a lead', async () => {
    renderApp('/attendance', 3)
    await screen.findByRole('heading', { level: 1, name: 'Take attendance' })
    expect(screen.getAllByText('Lead trainer')[0]).toBeInTheDocument()
  })

  it('sends someone who is not signed in to the sign in page', async () => {
    const { router } = renderApp('/overview', null)
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/sign-in')
  })

  it('opens and closes the phone menu', async () => {
    const user = userEvent.setup()
    renderApp('/home', 12)
    await screen.findByRole('heading', { level: 1, name: 'Home' })

    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    const menu = screen.getByRole('dialog', { name: 'Menu' })
    expect(within(menu).getByRole('link', { name: 'My profile' })).toBeInTheDocument()

    await user.click(within(menu).getByRole('link', { name: 'My profile' }))
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'My profile' })).toBeInTheDocument()
  })
})

import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { MOCK_PASSWORD } from '../../mocks/auth'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'

async function signIn(email: string, password = MOCK_PASSWORD) {
  // No pause between letters, so a slow laptop doesn't hit the 5 second limit
  const user = userEvent.setup({ delay: null })
  await user.type(await screen.findByLabelText('Email'), email)
  await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  return user
}

describe('sign in page', () => {
  // One test per role, so each sign in has its own time limit
  it.each([
    ['joseph.atallah@digitalhub.test', '/overview'],
    ['razan.aata@digitalhub.test', '/overview'],
    ['rim.almahmoud@digitalhub.test', '/attendance'],
    ['mona.yehia@digitalhub.test', '/hiring-requests'],
    ['jeneen.aboulaila@digitalhub.test', '/home'],
  ])('sends %s to %s after signing in', async (email, path) => {
    const { router } = renderApp('/sign-in', null)
    await signIn(email)
    await screen.findByRole('navigation', { name: 'Main menu' })
    expect(router.state.location.pathname).toBe(path)
  })

  it('says the email or password is wrong, without saying which', async () => {
    renderApp('/sign-in', null)
    await signIn('joseph.atallah@digitalhub.test', 'Password123?')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email or password is wrong. Check them and try again.',
    )
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
  })

  it('tells a turned off account to contact the admin', async () => {
    renderApp('/sign-in', null)
    await signIn('iyad.mansi@digitalhub.test')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This account is turned off. Contact the admin.',
    )
  })

  it('shows the button is working while it signs in', async () => {
    server.use(
      http.post('*/api/auth/login', async () => {
        await delay('infinite')
        return HttpResponse.json({})
      }),
    )
    renderApp('/sign-in', null)
    await signIn('joseph.atallah@digitalhub.test')

    const button = screen.getByRole('button', { name: 'Signing in' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
  })

  it('shows and hides the password', async () => {
    const user = userEvent.setup()
    renderApp('/sign-in', null)
    const password = await screen.findByLabelText('Password')
    expect(password).toHaveAttribute('type', 'password')

    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('goes back to the page that asked for sign in, if the role can open it', async () => {
    const director = renderApp('/cohorts', null)
    await screen.findByRole('heading', { name: 'Welcome back' })
    await signIn('joseph.atallah@digitalhub.test')
    await screen.findByRole('navigation', { name: 'Main menu' })
    expect(director.router.state.location.pathname).toBe('/cohorts')
    director.unmount()

    const trainee = renderApp('/cohorts', null)
    await screen.findByRole('heading', { name: 'Welcome back' })
    await signIn('jeneen.aboulaila@digitalhub.test')
    await screen.findByRole('navigation', { name: 'Main menu' })
    expect(trainee.router.state.location.pathname).toBe('/home')
  })

  it('skips the form for someone already signed in', async () => {
    const { router } = renderApp('/sign-in', 9)
    await screen.findByRole('navigation', { name: 'Main menu' })
    expect(router.state.location.pathname).toBe('/hiring-requests')
  })
})

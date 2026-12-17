import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { appRoutes } from '../app/router'
import { AuthProvider } from '../auth/AuthProvider'
import { mockSignIn } from '../mocks/auth'

// Renders the whole app at an address, signed in as a seed user (1 is the director, null is nobody)
export function renderApp(path: string, userId: number | null = 1) {
  mockSignIn(userId)
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] })
  const view = render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  )
  return { ...view, router }
}

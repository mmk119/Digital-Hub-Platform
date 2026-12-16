import type { RouteObject } from 'react-router'
import SignInPage from '../pages/auth/SignInPage'
import { AppLayout } from './AppLayout'
import { RouteError } from './RouteError'
import { RequireRole } from './RequireRole'
import { NotFoundPage, StartPage } from './SystemPages'
import { APP_ROUTES } from './routes'

export const appRoutes: RouteObject[] = [
  { path: '/sign-in', element: <SignInPage />, errorElement: <RouteError /> },
  {
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <StartPage /> },
      ...APP_ROUTES.map((route) => ({
        path: route.path,
        handle: { title: route.title },
        element: <RequireRole route={route} />,
      })),
      { path: '*', handle: { title: 'Page not found' }, element: <NotFoundPage /> },
    ],
  },
]

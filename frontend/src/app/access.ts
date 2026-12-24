import { matchPath } from 'react-router'
import { HOME_PATHS, type AuthUser } from '../auth/roles'
import { APP_ROUTES, type AppRoute } from './routes'

export function canOpen(route: AppRoute, user: AuthUser): boolean {
  if (!route.roles.includes(user.role)) {
    return false
  }
  return !(route.leadOnly && user.role === 'Trainer' && !user.isLead)
}

// The sidebar items for this user, in the order of APP_ROUTES
export function menuFor(user: AuthUser): AppRoute[] {
  return APP_ROUTES.filter((route) => route.menu?.includes(user.role) && canOpen(route, user))
}

// After sign in: back to the page they were sent away from, if their role can open it
export function startPageFor(user: AuthUser, from?: string): string {
  const allowed =
    from !== undefined &&
    APP_ROUTES.some((route) => matchPath(route.path, from) && canOpen(route, user))

  return allowed ? from : HOME_PATHS[user.role]
}

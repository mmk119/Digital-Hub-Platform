import type { AuthUser } from '../auth/roles'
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

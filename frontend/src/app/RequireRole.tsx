import { useAuth } from '../auth/AuthContext'
import { HOME_PATHS } from '../auth/roles'
import { canOpen } from './access'
import type { AppRoute } from './routes'
import { MessagePage } from './SystemPages'

// Shows the page only to the roles in its route; everyone else gets a clear message.
// The server is the real guard: this only keeps people away from pages they can't use.
export function RequireRole({ route }: { route: AppRoute }) {
  const { user } = useAuth()

  if (!user || !canOpen(route, user)) {
    return (
      <MessagePage
        title="You don't have access to this page"
        message="Your role can't open this page. If you think you should, ask the admin."
        linkTo={user ? HOME_PATHS[user.role] : '/sign-in'}
      />
    )
  }

  return route.page
}

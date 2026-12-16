import { Link, NavLink, useNavigate } from 'react-router'
import logo from '../assets/logo.png'
import { useAuth } from '../auth/AuthContext'
import { DEV_USERS } from '../auth/devUsers'
import { HOME_PATHS, initials } from '../auth/roles'
import { menuFor } from './access'

// Logo, the menu for this role, and who is signed in. The same on every page.
export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user, switchDevUser, signOut } = useAuth()
  const navigate = useNavigate()

  if (!user) {
    return null
  }

  return (
    <div className="flex h-full flex-col gap-6 px-4 py-6">
      <Link
        to={HOME_PATHS[user.role]}
        onClick={onNavigate}
        className="flex flex-col items-start gap-1.5 rounded-control px-2 py-1 no-underline"
      >
        <img src={logo} alt="The Digital Hub, go to your start page" className="h-[52px] w-auto" />
        <span className="text-[13px] text-muted">Digital-Hub Platform</span>
      </Link>

      <nav aria-label="Main menu">
        <ul className="flex flex-col gap-0.5">
          {menuFor(user).map((route) => (
            <li key={route.path}>
              <NavLink
                to={route.path}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex min-h-11 items-center rounded-control px-3 text-[15px] no-underline ${
                    isActive
                      ? 'bg-brand-tint font-bold text-brand-dark shadow-[inset_3px_0_0_var(--color-accent)]'
                      : 'font-medium text-ink hover:bg-paper-2'
                  }`
                }
              >
                {route.title}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-auto flex flex-col gap-3 border-t border-line px-2 pt-4">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="inline-flex size-10 flex-none items-center justify-center rounded-full bg-accent-tint text-[15px] font-bold text-accent-ink"
          >
            {initials(user.fullName)}
          </span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-[15px] font-bold">{user.fullName}</span>
            <span className="truncate text-sm text-muted">{user.subtitle ?? user.role}</span>
          </span>
        </div>

        {import.meta.env.DEV && (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">View as (development)</span>
            <select
              className="input text-sm"
              value={user.userId}
              onChange={(event) => {
                const next = DEV_USERS.find(
                  (devUser) => devUser.userId === Number(event.target.value),
                )
                if (next) {
                  switchDevUser(next.userId)
                  navigate(HOME_PATHS[next.role])
                  onNavigate?.()
                }
              }}
            >
              {DEV_USERS.map((devUser) => (
                <option key={devUser.userId} value={devUser.userId}>
                  {devUser.subtitle}, {devUser.fullName.split(' ')[0]}
                </option>
              ))}
            </select>
          </label>
        )}

        <button
          type="button"
          onClick={() => {
            signOut()
            navigate('/sign-in')
          }}
          className="min-h-11 cursor-pointer self-start rounded-control px-3 text-[15px] font-semibold text-brand hover:bg-brand-tint"
        >
          Sign out
        </button>
      </div>
    </div>
  )
}

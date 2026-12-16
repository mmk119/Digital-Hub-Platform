// Owner: Mohammad. SCRUM-24 (Day 2) builds the real form from design screen 1.
// Until then, in development you continue as one of the seed users.

import { Navigate, useNavigate } from 'react-router'
import logo from '../../assets/logo.png'
import { useAuth } from '../../auth/AuthContext'
import { DEV_USERS } from '../../auth/devUsers'
import { HOME_PATHS } from '../../auth/roles'
import { Button } from '../../components'

export default function SignInPage() {
  const { user, switchDevUser } = useAuth()
  const navigate = useNavigate()

  if (user) {
    return <Navigate to={HOME_PATHS[user.role]} replace />
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-page p-4">
      <section className="flex w-full max-w-md flex-col gap-6 rounded-card border border-line bg-paper p-8">
        <img src={logo} alt="The Digital Hub" className="h-14 w-auto self-start" />
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold text-heading">Welcome back</h1>
          <p className="text-muted">The sign in form comes with SCRUM-24.</p>
        </div>

        {import.meta.env.DEV && (
          <div className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold">Development: continue as a seed user</h2>
            {DEV_USERS.map((devUser) => (
              <Button
                key={devUser.userId}
                variant="secondary"
                className="justify-start"
                onClick={() => {
                  switchDevUser(devUser.userId)
                  navigate(HOME_PATHS[devUser.role], { replace: true })
                }}
              >
                Continue as {devUser.fullName}, {devUser.subtitle}
              </Button>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}

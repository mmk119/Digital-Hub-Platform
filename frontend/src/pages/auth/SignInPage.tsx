// Owner: Mohammad. SCRUM-51, design screen 1: email, password with a show toggle,
// one error box, and a button that shows it is working.

import { useEffect, useId, useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import { ApiError, errorMessage } from '../../api/client'
import { startPageFor } from '../../app/access'
import logo from '../../assets/logo.png'
import { useAuth } from '../../auth/AuthContext'
import { Button } from '../../components'
import { EyeIcon, EyeOffIcon } from '../../components/icons'

const WRONG_SIGN_IN = 'Email or password is wrong. Check them and try again.'

// The server's message is right for a turned off account, too many tries or a network problem
function signInError(error: unknown): string {
  if (error instanceof ApiError && (error.status === 401 || error.status === 400)) {
    return WRONG_SIGN_IN
  }
  return errorMessage(error)
}

export default function SignInPage() {
  const { user, signIn } = useAuth()
  const location = useLocation()
  const errorId = useId()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    document.title = 'Sign in | Digital-Hub Platform'
  }, [])

  // Signed in already, or just now: go to the right page for this role
  if (user) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={startPageFor(user, from)} replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      await signIn(email, password)
    } catch (caught) {
      setError(signInError(caught))
      setSubmitting(false)
    }
  }

  const wrongDetails = error === WRONG_SIGN_IN

  return (
    <div className="flex min-h-screen flex-wrap bg-page">
      <main className="flex flex-[1_1_520px] flex-col justify-center gap-8 px-6 py-12 md:px-[7vw] md:py-16">
        <img src={logo} alt="The Digital Hub" className="h-16 w-auto self-start" />

        <div className="flex max-w-[440px] flex-col gap-2">
          <h1 className="text-[36px] leading-tight font-extrabold text-heading">Welcome back</h1>
          <p className="text-[17px] text-muted">
            Sign in to Digital-Hub Platform with the email the center gave you.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex w-full max-w-[440px] flex-col gap-5"
          aria-describedby={error ? errorId : undefined}
        >
          {error && (
            <div
              id={errorId}
              role="alert"
              className="rounded-control border border-[#f5b5b5] bg-danger-tint px-4 py-3.5 text-[15px] font-semibold text-danger"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="sign-in-email" className="text-[15px] font-semibold">
              Email
            </label>
            <input
              id="sign-in-email"
              type="email"
              autoComplete="username"
              required
              className="input"
              value={email}
              aria-invalid={wrongDetails || undefined}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="sign-in-password" className="text-[15px] font-semibold">
              Password
            </label>
            <div className="relative">
              <input
                id="sign-in-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                className="input pr-44"
                value={password}
                aria-invalid={wrongDetails || undefined}
                onChange={(event) => setPassword(event.target.value)}
              />
              <Button
                variant="quiet"
                aria-pressed={showPassword}
                icon={showPassword ? <EyeOffIcon /> : <EyeIcon />}
                className="absolute top-0 right-0.5"
                onClick={() => setShowPassword((shown) => !shown)}
              >
                {showPassword ? 'Hide password' : 'Show password'}
              </Button>
            </div>
          </div>

          <Button type="submit" loading={submitting} className="min-h-12 w-full text-base">
            {submitting ? 'Signing in' : 'Sign in'}
          </Button>

          <p className="text-[15px] text-muted">
            Forgot your password? Ask the admin to set a new one for you.
          </p>
        </form>
      </main>

      <SheetIllustration />
    </div>
  )
}

// The drawing on the right from the design: an attendance sheet and two profile cards
function SheetIllustration() {
  const rows = [110, 90, 120, 80, 105, 95, 115, 85, 100, 120]

  return (
    <div
      aria-hidden="true"
      className="hidden flex-[1_1_480px] items-center justify-center border-l border-line bg-accent-tint p-16 lg:flex"
    >
      <div className="relative h-[520px] w-[460px]">
        <div className="absolute top-[30px] left-5 flex h-[440px] w-[380px] -rotate-3 flex-col rounded-md border border-line-strong bg-paper p-7">
          <div className="mb-[18px] h-2.5 w-[140px] rounded-sm bg-brand" />
          {rows.map((width, row) => (
            <div key={row} className="flex h-[34px] items-center border-b border-[#e2e8f0]">
              <div className="h-2 rounded-sm bg-line" style={{ width }} />
              <div className="ml-auto flex gap-1.5">
                {[0, 1, 2, 3].map((day) => (
                  <div
                    key={day}
                    className={`size-[18px] rounded-sm ${row === 4 && day === 0 ? 'bg-[#f5b5b5]' : 'bg-[#bfeaf4]'}`}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="absolute right-0 bottom-5 flex h-[220px] w-[170px] rotate-5 flex-col items-center gap-3 rounded-card border border-line-strong bg-paper pt-[18px]">
          <div className="h-2 w-10 rounded bg-line-strong" />
          <div className="size-16 rounded-full bg-brand-tint" />
          <div className="h-2.5 w-[110px] rounded-sm bg-ink" />
          <div className="h-2 w-20 rounded-sm bg-line" />
          <div className="mt-2 h-[26px] w-[130px] rounded bg-brand" />
        </div>

        <div className="absolute right-[120px] bottom-0 flex h-[190px] w-[150px] -rotate-[8deg] flex-col items-center gap-2.5 rounded-card border border-line-strong bg-paper pt-4">
          <div className="h-2 w-9 rounded bg-line-strong" />
          <div className="size-[54px] rounded-full bg-accent-tint" />
          <div className="h-[9px] w-24 rounded-sm bg-ink" />
          <div className="h-2 w-[70px] rounded-sm bg-line" />
        </div>
      </div>
    </div>
  )
}

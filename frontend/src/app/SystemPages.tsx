import { Link, Navigate } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { HOME_PATHS } from '../auth/roles'

// "/" sends each role to its own start page
export function StartPage() {
  const { user } = useAuth()
  return <Navigate to={user ? HOME_PATHS[user.role] : '/sign-in'} replace />
}

export function NotFoundPage() {
  const { user } = useAuth()
  return (
    <MessagePage
      title="We couldn't find this page"
      message="The address may be wrong, or the page was moved."
      linkTo={user ? HOME_PATHS[user.role] : '/sign-in'}
    />
  )
}

interface MessagePageProps {
  title: string
  message: string
  linkTo: string
}

export function MessagePage({ title, message, linkTo }: MessagePageProps) {
  return (
    <section className="flex flex-col items-start gap-3 rounded-card border border-line bg-paper p-8">
      <h2 className="text-xl font-bold text-heading">{title}</h2>
      <p className="text-[15px] text-muted">{message}</p>
      <Link
        to={linkTo}
        className="inline-flex min-h-11 items-center rounded-control bg-brand px-5 text-[15px] font-semibold text-white no-underline hover:bg-brand-dark"
      >
        Go to your start page
      </Link>
    </section>
  )
}

import { isRouteErrorResponse, useRouteError } from 'react-router'

// Shown if a page crashes while rendering, instead of a blank screen
export function RouteError() {
  const error = useRouteError()

  if (import.meta.env.DEV) {
    console.error(error)
  }

  const notFound = isRouteErrorResponse(error) && error.status === 404

  return (
    <main className="flex min-h-screen items-center justify-center bg-page p-4">
      <section
        role="alert"
        className="flex w-full max-w-md flex-col items-start gap-3 rounded-card border border-line bg-paper p-8"
      >
        <h1 className="text-2xl font-bold text-heading">
          {notFound ? "We couldn't find this page" : 'Something went wrong on this page'}
        </h1>
        <p className="text-muted">
          Reload the page. If it happens again, tell the team what you clicked.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-11 cursor-pointer rounded-control bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-dark"
        >
          Reload the page
        </button>
      </section>
    </main>
  )
}

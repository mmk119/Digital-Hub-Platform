// What a list shows when loading failed. "Try again" loads it again.

import { Button } from './Button'
import { StatusPill } from './StatusPill'

interface ErrorStateProps {
  title?: string
  message?: string
  onRetry?: () => void
}

export function ErrorState({
  title = "We couldn't load this",
  message = 'Check your internet connection, then try again. Nothing you saved was lost.',
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center"
    >
      <StatusPill tone="red">Not loaded</StatusPill>
      <h3 className="text-base font-bold text-heading">{title}</h3>
      <p className="max-w-sm text-sm text-muted">{message}</p>
      {onRetry && <Button onClick={onRetry}>Try again</Button>}
    </div>
  )
}

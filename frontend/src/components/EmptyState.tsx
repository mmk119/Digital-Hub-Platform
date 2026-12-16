// What a list shows when there is nothing in it yet: what is missing, why, and what to do.

import type { ReactNode } from 'react'

interface EmptyStateProps {
  title: string
  message?: string
  action?: ReactNode
}

export function EmptyState({ title, message, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <div
        aria-hidden="true"
        className="flex h-[76px] w-16 flex-col gap-2 rounded-md border-2 border-line-strong bg-paper px-2.5 py-3"
      >
        <span className="h-1.5 rounded-full bg-line" />
        <span className="h-1.5 w-[70%] rounded-full bg-line" />
        <span className="h-1.5 w-[85%] rounded-full bg-line" />
      </div>
      <h3 className="text-base font-bold text-heading">{title}</h3>
      {message && <p className="max-w-sm text-sm text-muted">{message}</p>}
      {action}
    </div>
  )
}

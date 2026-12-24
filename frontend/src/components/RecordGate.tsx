// An edit page waits for its record: a loading card, an error with "Try again",
// or "not found" with the way back. Then it shows the form with the record.

import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { ApiState } from '../hooks/useApi'
import { EmptyState } from './EmptyState'
import { ErrorState } from './ErrorState'
import { LoadingRows } from './LoadingRows'

interface RecordGateProps<T> {
  result: ApiState<T | null>
  back: { to: string; label: string }
  // ex: "Staff account not found"
  missing: string
  children: (record: T) => ReactNode
}

export function RecordGate<T>({ result, back, missing, children }: RecordGateProps<T>) {
  const record = result.data
  if (record) return children(record)

  return (
    <div className="mx-auto w-full max-w-3xl overflow-hidden rounded-card border border-line bg-paper">
      {result.loading || record === undefined ? (
        result.error ? (
          <ErrorState message={result.error} onRetry={result.reload} />
        ) : (
          <LoadingRows rows={4} columns={2} label="Loading" />
        )
      ) : (
        <EmptyState
          title={missing}
          message="It may have been removed, or the address is wrong."
          action={
            <Link to={back.to} className="font-semibold text-brand">
              Back to {back.label.toLowerCase()}
            </Link>
          }
        />
      )}
    </div>
  )
}

// SCRUM-84 hosts the trainee's requests here, alongside their attendance.
import { useState } from 'react'
import { api } from '../../api/client'
import { Button } from '../../components/Button'
import { ErrorState } from '../../components/ErrorState'
import { LoadingRows } from '../../components/LoadingRows'
import { StatusPill } from '../../components/StatusPill'
import { useApi } from '../../hooks/useApi'
import { dateRange, type Absence } from './absence'
import { RequestAbsencePanel } from './RequestAbsencePanel'

export default function MyAttendancePage() {
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  const result = useApi(
    (signal) => api.get<{ data: Absence[] }>('/me/absence-requests', { signal }),
    [],
  )
  const rows = result.data?.data ?? []
  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-heading">My absence requests</h2>
        <Button
          onClick={() => {
            setSent(false)
            setOpen(true)
          }}
        >
          Request an absence
        </Button>
      </div>
      {sent && (
        <p role="status" className="rounded-control bg-ok-tint p-3 text-ok">
          Request sent for review.
        </p>
      )}
      {result.loading ? (
        <LoadingRows label="Loading requests" />
      ) : result.error ? (
        <ErrorState message={result.error} onRetry={result.reload} />
      ) : rows.length === 0 ? (
        <p className="rounded-card border border-line bg-paper p-10 text-center text-muted">
          You have no absence requests yet.
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-card border border-line bg-paper">
          {rows.map((row) => (
            <li key={row.id} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{dateRange(row)}</strong>
                <StatusPill status={row.status} />
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-muted">{row.reason}</p>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <RequestAbsencePanel
          onClose={() => setOpen(false)}
          onSent={() => {
            setOpen(false)
            setSent(true)
            result.reload()
          }}
        />
      )}
    </section>
  )
}

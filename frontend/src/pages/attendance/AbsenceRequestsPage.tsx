// Staff inbox. Counts and rows come from the same server-scoped list.
import { useState } from 'react'
import { api } from '../../api/client'
import { ErrorState } from '../../components/ErrorState'
import { LoadingRows } from '../../components/LoadingRows'
import { useApi } from '../../hooks/useApi'
import { AbsenceTabs } from './AbsenceTabs'
import { dateRange, type Absence, type Status } from './absence'
import { AbsenceReview } from './AbsenceReview'
export default function AbsenceRequestsPage() {
  const result = useApi(
    (signal) => api.get<{ data: Absence[] }>('/absence-requests', { signal }),
    [],
  )
  const [status, setStatus] = useState<Status>('Pending')
  const [selected, setSelected] = useState<Absence | null>(null)
  const [message, setMessage] = useState('')
  const [cohort, setCohort] = useState('')
  const all = result.data?.data ?? []
  const cohorts = new Map(
    all.filter((r) => r.cohortId !== null).map((r) => [String(r.cohortId), r.cohortNumber]),
  )
  const rows = all.filter((r) => !cohort || String(r.cohortId) === cohort)
  const visible = rows.filter((r) => r.status === status)
  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-heading">Review absences</h2>
          <p className="mt-1 text-muted">Open a request to read the reason and review the dates.</p>
        </div>
        <label className="grid gap-1 font-semibold">
          Cohort
          <select className="input" value={cohort} onChange={(e) => setCohort(e.target.value)}>
            <option value="">All cohorts</option>
            {[...cohorts].map(([id, n]) => (
              <option key={id} value={id}>
                Cohort {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      {message && (
        <p role="status" className="rounded-control bg-brand-tint p-3 text-brand">
          {message}
        </p>
      )}
      {result.loading ? (
        <LoadingRows label="Loading requests" />
      ) : result.error ? (
        <ErrorState message={result.error} onRetry={result.reload} />
      ) : (
        <div className="overflow-hidden rounded-card border border-line bg-paper">
          <AbsenceTabs
            status={status}
            rows={rows}
            onSelect={(s) => {
              setStatus(s)
              setMessage('')
            }}
          />
          {visible.length === 0 ? (
            <p className="p-10 text-center text-muted">No {status.toLowerCase()} requests.</p>
          ) : (
            <ul className="divide-y divide-line">
              {visible.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    className="flex w-full flex-wrap items-center gap-3 px-5 py-4 text-left hover:bg-paper-2"
                    onClick={() => setSelected(row)}
                  >
                    <span className="min-w-40 flex-1">
                      <strong className="block text-heading">{row.fullName}</strong>
                      <span className="text-sm text-muted">
                        {row.cohortNumber ? 'Cohort ' + row.cohortNumber : 'No cohort'}
                      </span>
                    </span>
                    <span>{dateRange(row)}</span>
                    <span className="ml-auto font-semibold text-brand">View ›</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {selected && (
        <AbsenceReview
          row={selected}
          onClose={() => setSelected(null)}
          onReviewed={(msg) => {
            setMessage(msg)
            setSelected(null)
            result.reload()
          }}
        />
      )}
    </section>
  )
}

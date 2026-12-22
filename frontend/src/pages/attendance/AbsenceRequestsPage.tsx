import { useState } from 'react'
import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { ErrorState } from '../../components/ErrorState'
import { LoadingRows } from '../../components/LoadingRows'
import { StatusPill } from '../../components/StatusPill'
import { useApi } from '../../hooks/useApi'
import AbsenceDetailsPanel from './AbsenceDetailsPanel'
import type { AbsenceRequest, AbsenceStatus } from './absenceTypes'

const statuses: AbsenceStatus[] = ['Pending', 'Approved', 'Rejected']

function formatDate(date: string) {
  return new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

export default function AbsenceRequestsPage() {
  const { user } = useAuth()

  const [activeTab, setActiveTab] = useState<AbsenceStatus>('Pending')
  const [search, setSearch] = useState('')
  const [cohortId, setCohortId] = useState('')
  const [selectedRequest, setSelectedRequest] =
    useState<AbsenceRequest | null>(null)

  const result = useApi(
    (signal) =>
      api.get<{ data: AbsenceRequest[] }>('/absence-requests', { signal }),
    [user?.userId],
  )

  if (result.loading) {
    return <LoadingRows label="Loading absence requests" />
  }

  if (result.error) {
    return <ErrorState message={result.error} onRetry={result.reload} />
  }

  const requests = result.data?.data ?? []

  // Collect available cohorts without duplicates.
  const cohorts = new Map<number, number>()

  for (const request of requests) {
    if (request.cohortId !== null && request.cohortNumber !== null) {
      cohorts.set(request.cohortId, request.cohortNumber)
    }
  }

  // Filter by trainee name and cohort.
  const filteredRequests = requests.filter((request) => {
    const matchesSearch = request.fullName
      .toLowerCase()
      .includes(search.trim().toLowerCase())

    const matchesCohort =
      !cohortId || String(request.cohortId) === cohortId

    return matchesSearch && matchesCohort
  })

  // Show requests belonging to the selected tab.
  const visibleRequests = filteredRequests.filter(
    (request) => request.status === activeTab,
  )

  const pendingCount = filteredRequests.filter(
    (request) => request.status === 'Pending',
  ).length

  // Refresh requests after a decision.
  function handleReviewed() {
    setSelectedRequest(null)
    result.reload()
  }

  return (
    <section className="min-w-0 space-y-5">
      <p className="text-muted">
        {pendingCount} waiting for an answer
      </p>

      {/* Status tabs */}
      <div className="flex flex-wrap gap-3">
        {statuses.map((status) => {
          const count = filteredRequests.filter(
            (request) => request.status === status,
          ).length

          return (
            <button
              key={status}
              type="button"
              aria-pressed={activeTab === status}
              onClick={() => setActiveTab(status)}
              className={`rounded-control border px-4 py-2 text-sm font-semibold ${
                activeTab === status
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-line bg-paper text-heading'
              }`}
            >
              {status} ({count})
            </button>
          )
        })}
      </div>

      {/* Search and cohort filters */}
      <div className="flex flex-wrap items-end gap-4">
        <label className="grid min-w-0 flex-1 gap-1.5 text-sm font-semibold">
          Search
          <input
            type="search"
            className="input"
            placeholder="Search by trainee"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

        <label className="grid gap-1.5 text-sm font-semibold">
          Cohort
          <select
            className="input min-w-48"
            value={cohortId}
            onChange={(event) => setCohortId(event.target.value)}
          >
            <option value="">All cohorts</option>

            {Array.from(cohorts).map(([id, number]) => (
              <option key={id} value={id}>
                Cohort {number}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Empty state */}
      {visibleRequests.length === 0 ? (
        <div
          role="status"
          className="rounded-card border border-line bg-paper px-6 py-14 text-center"
        >
          <h2 className="font-bold text-heading">
            No absence requests found.
          </h2>

          <p className="mt-2 text-muted">
            Try another status or filter.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-card border border-line bg-paper">
          <table
            aria-label="Absence requests"
            className="w-full text-left text-sm"
          >
            <thead className="bg-slate-100 text-heading">
              <tr>
                <th className="px-4 py-4">Trainee</th>
                <th className="px-4 py-4">Cohort</th>
                <th className="px-4 py-4">Dates</th>
                <th className="px-4 py-4">Reason</th>
                <th className="px-4 py-4">Status</th>
              </tr>
            </thead>

            <tbody>
              {visibleRequests.map((request) => (
                <tr
                  key={request.id}
                  className="cursor-pointer border-t border-line hover:bg-slate-50"
                  onClick={() => setSelectedRequest(request)}
                >
                  <td className="px-4 py-4">
                    <button
                      type="button"
                      className="font-semibold text-heading hover:underline"
                      onClick={(event) => {
                        event.stopPropagation()
                        setSelectedRequest(request)
                      }}
                    >
                      {request.fullName}
                    </button>
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap">
                    {request.cohortNumber !== null
                      ? `Cohort ${request.cohortNumber}`
                      : '—'}
                  </td>

                  <td className="px-4 py-4">
                    {request.startDate === request.endDate
                      ? formatDate(request.startDate)
                      : `${formatDate(request.startDate)} to ${formatDate(request.endDate)}`}
                  </td>

                  <td className="max-w-64 px-4 py-4 wrap-anywhere">
                    {request.reason}
                  </td>

                  <td className="px-4 py-4">
                    <StatusPill status={request.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Request details and review actions */}
      {selectedRequest && (
        <AbsenceDetailsPanel
          request={selectedRequest}
          onClose={() => setSelectedRequest(null)}
          onReviewed={handleReviewed}
        />
      )}
    </section>
  )
}
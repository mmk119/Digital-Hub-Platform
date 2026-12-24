import { useState } from 'react'
import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { ErrorState } from '../../components/ErrorState'
import { LoadingRows } from '../../components/LoadingRows'
import { StatusPill } from '../../components/StatusPill'
import { Table, type Column } from '../../components/Table'
import { useApi } from '../../hooks/useApi'
import AbsenceDetailsPanel from './AbsenceDetailsPanel'
import { formatDateRange } from './absenceDates'
import type { AbsenceRequest, AbsenceStatus } from './absenceTypes'

const statuses: AbsenceStatus[] = ['Pending', 'Approved', 'Rejected']

const columns: Column<AbsenceRequest>[] = [
  {
    key: 'fullName',
    header: 'Trainee',
    render: (request) => <span className="wrap-anywhere">{request.fullName}</span>,
  },
  {
    key: 'cohortNumber',
    header: 'Cohort',
    render: (request) =>
      request.cohortNumber !== null ? `Cohort ${request.cohortNumber}` : 'No cohort',
  },
  {
    key: 'dates',
    header: 'Dates',
    render: (request) => formatDateRange(request.startDate, request.endDate),
  },
  {
    key: 'reason',
    header: 'Reason',
    render: (request) => <span className="block min-w-0 wrap-anywhere">{request.reason}</span>,
  },
  {
    key: 'status',
    header: 'Status',
    render: (request) => <StatusPill status={request.status} />,
  },
]

export default function AbsenceRequestsPage() {
  const { user } = useAuth()

  const [activeTab, setActiveTab] = useState<AbsenceStatus>('Pending')
  const [search, setSearch] = useState('')
  const [cohortId, setCohortId] = useState('')
  const [selectedRequest, setSelectedRequest] = useState<AbsenceRequest | null>(null)

  const result = useApi(
    (signal) =>
      api.get<{ data: AbsenceRequest[] }>('/absence-requests', {
        signal,
      }),
    [user?.userId],
  )

  if (result.loading) {
    return <LoadingRows label="Loading absence requests" />
  }

  if (result.error) {
    return <ErrorState message={result.error} onRetry={result.reload} />
  }

  const requests = result.data?.data ?? []

  // Count all pending requests independently of the filters.
  const pendingCount = requests.filter((request) => request.status === 'Pending').length

  // Collect available cohorts without duplicates.
  const cohorts = new Map<number, number>()

  for (const request of requests) {
    if (request.cohortId !== null && request.cohortNumber !== null) {
      cohorts.set(request.cohortId, request.cohortNumber)
    }
  }

  // Filter requests by trainee name and cohort.
  const filteredRequests = requests.filter((request) => {
    const matchesSearch = request.fullName.toLowerCase().includes(search.trim().toLowerCase())

    const matchesCohort = !cohortId || String(request.cohortId) === cohortId

    return matchesSearch && matchesCohort
  })

  // Show requests belonging to the selected tab.
  const visibleRequests = filteredRequests.filter((request) => request.status === activeTab)

  // Refresh the list after a review decision.
  function handleReviewed() {
    setSelectedRequest(null)
    result.reload()
  }

  return (
    <section className="min-w-0 space-y-5">
      <p className="text-muted">{pendingCount} waiting for an answer</p>

      {/* Status tabs */}
      <div className="flex flex-wrap gap-3">
        {statuses.map((status) => {
          const count = filteredRequests.filter((request) => request.status === status).length

          return (
            <button
              key={status}
              type="button"
              aria-pressed={activeTab === status}
              onClick={() => setActiveTab(status)}
              className={`rounded-control border px-4 py-2 text-sm font-semibold ${
                activeTab === status
                  ? 'border-brand bg-brand text-paper'
                  : 'border-line bg-paper text-heading'
              }`}
            >
              {status} ({count})
            </button>
          )
        })}
      </div>

      {/* Search and cohort filters */}
      <div className="grid min-w-0 gap-4 sm:grid-cols-[1fr_auto]">
        <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
          Search
          <input
            type="search"
            className="input w-full min-w-0"
            placeholder="Search by trainee"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

        <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
          Cohort
          <select
            className="input w-full min-w-0 sm:min-w-48"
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

      {/* Shared responsive table with phone cards and empty states. */}
      <Table
        caption="Absence requests"
        columns={columns}
        rows={visibleRequests}
        rowKey={(request) => request.id}
        onRowClick={setSelectedRequest}
        empty={{
          title: 'No absence requests found.',
          message:
            requests.length === 0
              ? 'No absence requests have been submitted yet.'
              : 'Try another status or filter.',
        }}
      />

      {/* Request details and review actions */}
      {selectedRequest && (
        <AbsenceDetailsPanel
          key={selectedRequest.id}
          request={selectedRequest}
          onClose={() => setSelectedRequest(null)}
          onReviewed={handleReviewed}
        />
      )}
    </section>
  )
}

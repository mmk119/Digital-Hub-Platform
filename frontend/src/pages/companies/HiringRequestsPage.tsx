import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { Button, StatusPill, Table, type Column } from '../../components'
import { useApi } from '../../hooks/useApi'
import type { HiringRequestListItem, HiringStatus } from './types'

const statuses: HiringStatus[] = ['Open', 'Matching', 'Sent', 'Closed', 'Cancelled']

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function formatDate(value: string): string {
  return dateFormat.format(new Date(`${value.slice(0, 10)}T00:00:00Z`))
}

const columns: Column<HiringRequestListItem>[] = [
  {
    key: 'companyName',
    header: 'Company',
    render: (request) => (
      <span className="font-semibold [overflow-wrap:anywhere]">{request.companyName}</span>
    ),
  },
  {
    key: 'roleTitle',
    header: 'Role',
    render: (request) => (
      <Link
        to={`/hiring-requests/${request.hiringRequestId}`}
        className="font-medium text-brand hover:underline [overflow-wrap:anywhere]"
      >
        {request.roleTitle}
      </Link>
    ),
  },
  {
    key: 'developersNeeded',
    header: 'Needed',
    render: (request) => request.developersNeeded,
  },
  {
    key: 'traineeCounts',
    header: 'Sent / accepted',
    render: (request) => (
      <div className="space-y-1 text-sm">
        <p>
          <span className="font-semibold">{request.sentCount}</span> sent
        </p>
        <p>
          <span className="font-semibold text-ok">{request.acceptedCount}</span> accepted
        </p>
      </div>
    ),
  },
  {
    key: 'createdAt',
    header: 'Date',
    render: (request) => formatDate(request.createdAt),
  },
  {
    key: 'status',
    header: 'Status',
    render: (request) => <StatusPill status={request.status} />,
  },
]

export default function HiringRequestsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<HiringStatus | ''>('')
  const [companyId, setCompanyId] = useState('')

  const canManage = user?.role === 'Director' || user?.role === 'EmploymentOfficer'

  // Keep the full list for summary counts and company filter options.
  const result = useApi(
    async (signal) => {
      const all = api.get<{ data: HiringRequestListItem[] }>('/hiring-requests', { signal })

      const filtered =
        status || companyId
          ? api.get<{ data: HiringRequestListItem[] }>('/hiring-requests', {
              signal,
              query: { status, companyId },
            })
          : all

      const [allResponse, filteredResponse] = await Promise.all([all, filtered])

      return {
        all: allResponse.data,
        rows: filteredResponse.data,
      }
    },
    [user?.userId, status, companyId],
  )

  const requests = result.data?.all ?? []
  const rows = result.data?.rows ?? []

  const companies = [
    ...new Map(requests.map((request) => [request.companyId, request.companyName])).entries(),
  ].sort(([, first], [, second]) => first.localeCompare(second))

  const searchTerm = search.trim().toLowerCase()

  const filteredRequests = rows.filter(
    (request) =>
      request.companyName.toLowerCase().includes(searchTerm) ||
      request.roleTitle.toLowerCase().includes(searchTerm),
  )

  const openCount = requests.filter((request) => request.status === 'Open').length

  const sentCount = requests.filter((request) => request.status === 'Sent').length

  const hasFilters = Boolean(searchTerm || status || companyId)

  function clearFilters() {
    setSearch('')
    setStatus('')
    setCompanyId('')
  }

  function createRequest() {
    navigate('/hiring-requests/new')
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-heading">Hiring requests</h2>

          {!result.loading && !result.error && (
            <p className="mt-1 text-sm text-muted">
              {openCount} open, {sentCount} sent to a company
            </p>
          )}
        </div>

        {canManage && (
          <Button className="max-sm:w-full" onClick={createRequest}>
            Create hiring request
          </Button>
        )}
      </header>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <label htmlFor="hiring-search" className="text-sm font-semibold">
            Search
          </label>

          <input
            id="hiring-search"
            type="search"
            placeholder="Search by company or role"
            className="input"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5 lg:w-48">
          <label htmlFor="hiring-status" className="text-sm font-semibold">
            Status
          </label>

          <select
            id="hiring-status"
            className="input"
            value={status}
            onChange={(event) => setStatus(event.target.value as HiringStatus | '')}
          >
            <option value="">All statuses</option>

            {statuses.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5 lg:w-56">
          <label htmlFor="hiring-company" className="text-sm font-semibold">
            Company
          </label>

          <select
            id="hiring-company"
            className="input"
            value={companyId}
            onChange={(event) => setCompanyId(event.target.value)}
          >
            <option value="">All companies</option>

            {companies.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>

        {hasFilters && (
          <Button variant="quiet" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
      </div>

      <Table
        caption="Hiring requests"
        columns={columns}
        rows={filteredRequests}
        rowKey={(request) => request.hiringRequestId}
        loading={result.loading}
        error={result.error}
        onRetry={result.reload}
        empty={
          hasFilters
            ? {
                title: 'No hiring requests found',
                message: 'Try a different search or clear the filters.',
                action: (
                  <Button variant="secondary" onClick={clearFilters}>
                    Clear filters
                  </Button>
                ),
              }
            : {
                title: 'No hiring requests yet',
                message: 'Hiring requests from partner companies will appear here.',
                action: canManage ? (
                  <Button onClick={createRequest}>Create hiring request</Button>
                ) : undefined,
              }
        }
      />
    </section>
  )
}

import { Table, type Column } from '../../components/Table'
import { StatusPill } from '../../components/StatusPill'
import type { MyAbsenceRequest } from './myAttendanceTypes'

interface Props {
  requests: MyAbsenceRequest[]
  loading: boolean
  error: string | null
  onRetry: () => void
}

function formatDate(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

const columns: Column<MyAbsenceRequest>[] = [
  {
    key: 'dates',
    header: 'Dates',
    render: (request) =>
      request.startDate === request.endDate
        ? formatDate(request.startDate)
        : `${formatDate(request.startDate)} to ${formatDate(request.endDate)}`,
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
  {
    key: 'reviewedByName',
    header: 'Reviewed by',
    render: (request) =>
      request.status === 'Pending'
        ? 'Awaiting review'
        : (request.reviewedByName ?? 'Not available'),
  },
]

export default function AbsenceHistory({ requests, loading, error, onRetry }: Props) {
  return (
    <section className="min-w-0 space-y-4">
      <h2 className="text-xl font-bold text-heading">My absence requests</h2>

      <Table
        caption="My absence requests"
        columns={columns}
        rows={requests}
        rowKey={(request) => request.id}
        loading={loading}
        error={error}
        onRetry={onRetry}
        empty={{
          title: 'No absence requests yet.',
          message: 'Your absence requests will appear here after you submit them.',
        }}
      />
    </section>
  )
}

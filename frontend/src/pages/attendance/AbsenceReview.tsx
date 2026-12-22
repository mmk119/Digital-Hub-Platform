// A final decision has no comment field and cannot be reversed.
import { useState } from 'react'
import { api, ApiError, errorMessage } from '../../api/client'
import { Button } from '../../components/Button'
import { StatusPill } from '../../components/StatusPill'
import { dateRange, type Absence, type Decision } from './absence'
import { SidePanel } from '../../components/SidePanel'
export function AbsenceReview({
  row,
  onClose,
  onReviewed,
}: {
  row: Absence
  onClose: () => void
  onReviewed: (message: string) => void
}) {
  const [busy, setBusy] = useState<Decision | null>(null)
  const [error, setError] = useState('')
  async function decide(status: Decision) {
    if (busy) return
    setBusy(status)
    setError('')
    try {
      await api.patch('/absence-requests/' + row.id, { status })
      onReviewed(row.fullName + '’s request was ' + status.toLowerCase() + '.')
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        onReviewed('Another reviewer already answered this request.')
        return
      }
      setError(errorMessage(e))
      setBusy(null)
    }
  }
  return (
    <SidePanel
      title="Absence request"
      open
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <StatusPill status={row.status} />
      <h3 className="mt-5 text-lg font-bold">{row.fullName}</h3>
      <p className="mt-1 text-muted">
        {row.cohortNumber ? 'Cohort ' + row.cohortNumber : 'No cohort'}
      </p>
      <p className="mt-6 font-semibold">{dateRange(row)}</p>
      <h4 className="mt-6 text-sm font-bold text-muted">Reason</h4>
      <p className="mt-2 whitespace-pre-wrap break-words">{row.reason}</p>
      {error && (
        <p role="alert" className="mt-4 text-danger">
          {error}
        </p>
      )}
      {row.status === 'Pending' && (
        <div className="mt-8 grid gap-3 border-t border-line pt-5">
          <p className="text-sm text-muted">
            This decision is final. Approval changes saved absences to Excused.
          </p>
          <Button
            disabled={!!busy}
            loading={busy === 'Approved'}
            onClick={() => decide('Approved')}
          >
            Approve request
          </Button>
          <Button
            variant="danger"
            disabled={!!busy}
            loading={busy === 'Rejected'}
            onClick={() => decide('Rejected')}
          >
            Reject request
          </Button>
        </div>
      )}
    </SidePanel>
  )
}

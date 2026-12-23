import { useState } from 'react'
import { api, ApiError, errorMessage } from '../../api/client'
import { Button } from '../../components/Button'
import { SidePanel } from '../../components/SidePanel'
import { StatusPill } from '../../components/StatusPill'
import { formatDateRange, formatSentTime } from './absenceDates'
import type { AbsenceRequest, AbsenceDecision } from './absenceTypes'

interface Props {
  request: AbsenceRequest
  onClose: () => void
  onReviewed: () => void
}

export default function AbsenceDetailsPanel({ request, onClose, onReviewed }: Props) {
  const [saving, setSaving] = useState<AbsenceDecision | null>(null)
  const [error, setError] = useState('')
  const [alreadyReviewed, setAlreadyReviewed] = useState(false)

  async function handleDecision(status: AbsenceDecision) {
    if (saving || alreadyReviewed) return

    setSaving(status)
    setError('')

    try {
      await api.patch<{ data: AbsenceRequest }>(`/absence-requests/${request.id}`, { status })

      onReviewed()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setAlreadyReviewed(true)
      }

      setError(errorMessage(err))
    } finally {
      setSaving(null)
    }
  }

  return (
    <SidePanel
      open={true}
      title={request.fullName}
      onClose={() => {
        if (!saving) {
          if (alreadyReviewed) onReviewed()
          else onClose()
        }
      }}
    >
      <div className="space-y-5">
        <StatusPill status={request.status} />

        <dl className="grid grid-cols-[90px_minmax(0,1fr)] gap-4 text-sm">
          <dt className="text-muted">Cohort</dt>
          <dd>{request.cohortNumber !== null ? `Cohort ${request.cohortNumber}` : 'No cohort'}</dd>

          <dt className="text-muted">Dates</dt>
          <dd>{formatDateRange(request.startDate, request.endDate)}</dd>

          <dt className="text-muted">Reason</dt>
          <dd className="min-w-0 wrap-anywhere whitespace-pre-wrap">{request.reason}</dd>

          <dt className="text-muted">Sent</dt>
          <dd>{formatSentTime(request.createdAt)}</dd>

          {request.status !== 'Pending' && request.reviewedByName && (
            <>
              <dt className="text-muted">Reviewed by</dt>
              <dd className="min-w-0 wrap-anywhere">{request.reviewedByName}</dd>
            </>
          )}
        </dl>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        {request.status === 'Pending' && !alreadyReviewed && (
          <div className="flex flex-wrap gap-3">
            <Button
              variant="primary"
              loading={saving === 'Approved'}
              disabled={saving !== null}
              onClick={() => handleDecision('Approved')}
            >
              Approve request
            </Button>

            <Button
              variant="danger"
              loading={saving === 'Rejected'}
              disabled={saving !== null}
              onClick={() => handleDecision('Rejected')}
            >
              Reject request
            </Button>
          </div>
        )}
      </div>
    </SidePanel>
  )
}

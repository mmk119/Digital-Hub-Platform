import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { api, ApiError, errorMessage } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingRows,
  StatusPill,
} from '../../components'
import { useApi } from '../../hooks/useApi'
import { SentTraineesSection } from './SentTraineesSection'
import type { HiringRequestDetail, HiringRequestStatusBody } from './types'

type StatusAction = HiringRequestStatusBody['status']

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function formatDate(value: string | null): string {
  if (!value) {
    return 'No deadline'
  }

  return dateFormat.format(new Date(`${value.slice(0, 10)}T00:00:00Z`))
}

export default function HiringRequestDetailPage() {
  const { requestId } = useParams()
  const { user } = useAuth()

  const canManage = user?.role === 'Director' || user?.role === 'EmploymentOfficer'

  const result = useApi(
    async (signal) => {
      try {
        const response = await api.get<{
          data: HiringRequestDetail
        }>(`/hiring-requests/${encodeURIComponent(requestId ?? '')}`, { signal })

        return response.data
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 404) {
          return null
        }

        throw cause
      }
    },
    [requestId, user?.userId],
  )

  if (result.loading) {
    return <LoadingRows label="Loading hiring request" />
  }

  if (result.error) {
    return <ErrorState message={result.error} onRetry={result.reload} />
  }

  if (!result.data) {
    return (
      <EmptyState
        title="Hiring request not found"
        message="This hiring request may no longer be available."
        action={
          <Link to="/hiring-requests" className="font-semibold text-brand hover:underline">
            Back to hiring requests
          </Link>
        }
      />
    )
  }

  return (
    <HiringRequestDetails
      key={result.data.hiringRequestId}
      request={result.data}
      canManage={canManage}
      onUpdated={result.reload}
    />
  )
}

interface HiringRequestDetailsProps {
  request: HiringRequestDetail
  canManage: boolean
  onUpdated: () => void
}

function HiringRequestDetails({ request, canManage, onUpdated }: HiringRequestDetailsProps) {
  const [action, setAction] = useState<StatusAction | null>(null)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState<string | null>(null)

  const canCancel = canManage && (request.status === 'Open' || request.status === 'Matching')

  const canClose = canManage && request.status === 'Sent'

  function openConfirmation(nextStatus: StatusAction) {
    setActionError(null)
    setAction(nextStatus)
  }

  function closeConfirmation() {
    if (!saving) {
      setAction(null)
      setActionError(null)
    }
  }

  async function updateStatus() {
    if (!action || saving) {
      return
    }

    const body: HiringRequestStatusBody = {
      status: action,
    }

    setSaving(true)
    setActionError(null)

    try {
      await api.patch<{ data: HiringRequestDetail }>(
        `/hiring-requests/${request.hiringRequestId}/status`,
        body,
      )

      setAction(null)
      onUpdated()
    } catch (cause) {
      setActionError(errorMessage(cause))
    } finally {
      setSaving(false)
    }
  }

  async function downloadJd() {
    if (downloading) {
      return
    }

    setDownloading(true)
    setDownloadError(null)

    try {
      const { blob, fileName } = await api.download(
        `/hiring-requests/${request.hiringRequestId}/jd`,
        `hiring-request-${request.hiringRequestId}.pdf`,
      )

      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = url
      link.download = fileName

      document.body.appendChild(link)
      link.click()
      link.remove()

      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (cause) {
      setDownloadError(errorMessage(cause))
    } finally {
      setDownloading(false)
    }
  }

  const jdUrl = `${import.meta.env.VITE_API_URL ?? ''}${request.jdUrl}`

  return (
    <section className="mx-auto max-w-[1200px] space-y-5">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <Link to="/hiring-requests" className="text-brand hover:underline">
          Hiring requests
        </Link>

        <span aria-hidden="true">/</span>

        <span aria-current="page">{request.roleTitle}</span>
      </nav>

      <header className="rounded-card border border-line bg-paper p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-2xl font-bold text-heading [overflow-wrap:anywhere]">
                {request.roleTitle}
              </h2>

              <StatusPill status={request.status} />
            </div>

            {canManage ? (
              <Link
                to={`/companies/${request.companyId}`}
                className="font-medium text-brand hover:underline"
              >
                {request.companyName}
              </Link>
            ) : (
              <p className="text-muted">{request.companyName}</p>
            )}
          </div>

          {(canCancel || canClose) && (
            <div className="flex flex-wrap gap-2 max-sm:w-full">
              {canCancel && (
                <Button
                  variant="danger"
                  className="max-sm:w-full"
                  onClick={() => openConfirmation('Cancelled')}
                >
                  Cancel request
                </Button>
              )}

              {canClose && (
                <Button
                  variant="secondary"
                  className="max-sm:w-full"
                  onClick={() => openConfirmation('Closed')}
                >
                  Close request
                </Button>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-4 rounded-card border border-line bg-paper p-5">
          <h3 className="text-lg font-bold text-heading">Request information</h3>

          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted">Company</dt>
              <dd className="mt-1 font-medium">{request.companyName}</dd>
            </div>

            <div>
              <dt className="text-sm text-muted">Role title</dt>
              <dd className="mt-1 font-medium [overflow-wrap:anywhere]">{request.roleTitle}</dd>
            </div>

            <div>
              <dt className="text-sm text-muted">Trainees needed</dt>
              <dd className="mt-1 font-medium">{request.developersNeeded}</dd>
            </div>

            <div>
              <dt className="text-sm text-muted">Deadline</dt>
              <dd className="mt-1 font-medium">{formatDate(request.deadline)}</dd>
            </div>

            <div>
              <dt className="text-sm text-muted">Created date</dt>
              <dd className="mt-1 font-medium">{formatDate(request.createdAt)}</dd>
            </div>

            <div>
              <dt className="text-sm text-muted">Status</dt>
              <dd className="mt-1">
                <StatusPill status={request.status} />
              </dd>
            </div>
          </dl>
        </section>

        <section className="space-y-4 rounded-card border border-line bg-paper p-5">
          <h3 className="text-lg font-bold text-heading">Matching overview</h3>

          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-control border border-line bg-paper-2 p-4">
              <dt className="text-sm text-muted">Needed</dt>
              <dd className="mt-2 text-2xl font-bold text-heading">{request.developersNeeded}</dd>
            </div>

            <div className="rounded-control border border-line bg-paper-2 p-4">
              <dt className="text-sm text-muted">Sent</dt>
              <dd className="mt-2 text-2xl font-bold text-heading">{request.sentCount}</dd>
            </div>

            <div className="rounded-control border border-line bg-paper-2 p-4">
              <dt className="text-sm text-muted">Accepted</dt>
              <dd className="mt-2 text-2xl font-bold text-ok">{request.acceptedCount}</dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="space-y-4 rounded-card border border-line bg-paper p-5">
        <h3 className="text-lg font-bold text-heading">Job description</h3>

        {request.jdUrl ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-control border border-line bg-paper-2 p-4">
            <div>
              <p className="font-semibold">Job description (PDF)</p>

              <p className="mt-1 text-sm text-muted">
                The job description is used for AI matching.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href={jdUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-semibold text-brand hover:underline"
              >
                View PDF
              </a>

              <Button variant="secondary" loading={downloading} onClick={downloadJd}>
                Download PDF
              </Button>
            </div>
          </div>
        ) : (
          <div className="whitespace-pre-wrap rounded-control border border-line bg-paper-2 p-4 text-sm [overflow-wrap:anywhere]">
            {request.jdText ?? 'No job description text available.'}
          </div>
        )}

        {request.warning && (
          <p
            role="status"
            className="rounded-control border border-line bg-paper-2 p-3 text-sm font-medium text-ink"
          >
            {request.warning}
          </p>
        )}

        {downloadError && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {downloadError}
          </p>
        )}
      </section>

      {canManage &&
        (request.sentCount > 0 || request.status === 'Sent' || request.status === 'Closed') && (
          <SentTraineesSection requestId={request.hiringRequestId} onUpdated={onUpdated} />
        )}

      <ConfirmDialog
        open={action !== null}
        title={action === 'Cancelled' ? 'Cancel hiring request?' : 'Close hiring request?'}
        confirmLabel={action === 'Cancelled' ? 'Cancel request' : 'Close request'}
        cancelLabel="Keep request"
        danger={action === 'Cancelled'}
        loading={saving}
        error={actionError}
        onConfirm={updateStatus}
        onCancel={closeConfirmation}
      >
        {action === 'Cancelled' ? (
          <p>
            This hiring request will be cancelled and will no longer continue through the hiring
            process. This action cannot be undone.
          </p>
        ) : (
          <p>
            Every sent trainee must have a company answer before closing. This action cannot be
            undone.
          </p>
        )}
      </ConfirmDialog>
    </section>
  )
}

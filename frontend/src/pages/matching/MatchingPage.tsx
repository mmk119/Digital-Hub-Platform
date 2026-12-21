// Owner: Mohammad. SCRUM-34, design screen 18: the lead trainer runs AI matching on a hiring request
// and reads the ranked list. /matching lists the requests to match; /matching/:requestId is one request.
// Editing the list, the CV panel (SCRUM-35) and sending it (SCRUM-36) come next.

import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { api, errorMessage } from '../../api/client'
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingRows,
  StatusPill,
} from '../../components'
import { useApi } from '../../hooks/useApi'
import type { HiringRequestListItem } from '../companies/types'
import { MatchCard } from './MatchCard'
import { CAN_RUN, formatDate, type MatchingList, type MatchingRun } from './matchingTypes'

export default function MatchingPage() {
  const { requestId } = useParams()
  return requestId ? <RequestMatching requestId={requestId} /> : <RequestsToMatch />
}

// /matching: the requests that are waiting for a list
function RequestsToMatch() {
  const requests = useApi(
    (signal) => api.get<{ data: HiringRequestListItem[] }>('/hiring-requests', { signal }),
    [],
  )
  const open = requests.data?.data.filter((item) => CAN_RUN.includes(item.status))

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold text-heading">Hiring requests to match</h2>
        <p className="text-muted">
          Pick a request, run AI matching, then check the ranked list before sending it.
        </p>
      </div>

      {requests.loading && !open ? (
        <LoadingRows label="Loading hiring requests" />
      ) : requests.error ? (
        <ErrorState message={requests.error} onRetry={requests.reload} />
      ) : !open?.length ? (
        <EmptyState
          title="No hiring requests to match"
          message="When the employment officer adds a hiring request, it shows up here."
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {open.map((item) => (
            <li
              key={item.hiringRequestId}
              className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-heading [overflow-wrap:anywhere]">
                    {item.companyName}
                  </p>
                  <p className="text-muted">{item.roleTitle}</p>
                </div>
                <StatusPill status={item.status} />
              </div>
              <p className="text-sm">
                {item.developersNeeded} needed
                {item.deadline ? `, deadline ${formatDate(item.deadline)}` : ''}
              </p>
              <Link
                to={`/matching/${item.hiringRequestId}`}
                className="self-start font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2"
              >
                {item.status === 'Open' ? 'Start matching' : 'Open the list'}{' '}
                <span className="sr-only">
                  for {item.companyName}, {item.roleTitle}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// /matching/:requestId: the request summary, the run button and the ranked list
function RequestMatching({ requestId }: { requestId: string }) {
  const loaded = useApi(
    (signal) =>
      api.get<{ data: MatchingList }>(`/hiring-requests/${requestId}/matches`, { signal }),
    [requestId],
  )
  // The answer of the last run replaces the loaded list until the page loads again
  const [ran, setRan] = useState<MatchingRun | null>(null)
  const [running, setRunning] = useState(false)
  const [asking, setAsking] = useState(false)
  const [runError, setRunError] = useState<string | null>(null)

  const list = ran ?? loaded.data?.data

  if (!list) {
    return loaded.error ? (
      <ErrorState message={loaded.error} onRetry={loaded.reload} />
    ) : (
      <LoadingRows label="Loading the matching list" />
    )
  }

  const { request, matches } = list
  const canRun = CAN_RUN.includes(request.status)
  const aiSuggestions = matches.filter(
    (item) => item.source === 'AI' && item.status === 'Suggested',
  ).length
  const suggested = matches.filter((item) => item.status === 'Suggested').length
  const sent = matches.filter((item) => item.status !== 'Suggested' && item.status !== 'Removed')

  async function runMatching() {
    setAsking(false)
    setRunning(true)
    setRunError(null)

    try {
      const answer = await api.post<{ data: MatchingRun }>(
        `/hiring-requests/${requestId}/matching/run`,
      )
      setRan(answer.data)
    } catch (caught) {
      setRunError(errorMessage(caught))
    } finally {
      setRunning(false)
    }
  }

  // A new run replaces the AI suggestions, so the lead confirms first when there are some
  const startRun = () => (aiSuggestions ? setAsking(true) : void runMatching())

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link to="/matching" className="text-brand underline focus-visible:outline-2">
          AI matching
        </Link>{' '}
        / {request.companyName}
      </nav>

      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold text-heading [overflow-wrap:anywhere]">
          {request.companyName}: {request.roleTitle}
        </h2>
        <p className="text-muted">
          {request.developersNeeded} {request.developersNeeded === 1 ? 'trainee' : 'trainees'}{' '}
          needed. Status: {request.status}.
        </p>
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <aside
          aria-label="Request summary"
          className="flex min-w-0 flex-[1_1_250px] flex-col gap-4 rounded-2xl border border-line bg-paper p-5 lg:max-w-80"
        >
          <h3 className="text-lg font-bold text-heading">Request summary</h3>
          <dl className="flex flex-col gap-2.5 text-[15px]">
            <SummaryRow label="Company" value={request.companyName} />
            <SummaryRow label="Role" value={request.roleTitle} />
            <SummaryRow label="Trainees needed" value={String(request.developersNeeded)} />
            <SummaryRow
              label="Deadline"
              value={request.deadline ? formatDate(request.deadline) : 'No deadline'}
            />
            <div>
              <dt className="text-sm text-muted">Status</dt>
              <dd className="mt-1">
                <StatusPill status={request.status} />
              </dd>
            </div>
          </dl>
          <div className="border-t border-line" />
          <h3 className="text-lg font-bold text-heading">Job description</h3>
          <p className="text-sm whitespace-pre-line [overflow-wrap:anywhere]">
            {request.jdText?.trim() || "The text of this JD couldn't be read."}
          </p>
          <a
            href={request.jdUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2"
          >
            Open the JD (PDF)
          </a>
        </aside>

        <section
          aria-label="Ranked trainees"
          className="flex min-w-0 flex-[999_1_420px] flex-col gap-4"
        >
          {canRun && (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant={matches.length ? 'secondary' : 'primary'}
                loading={running}
                onClick={startRun}
              >
                {running
                  ? 'Reading the job description and profiles'
                  : aiSuggestions
                    ? 'Run AI matching again'
                    : 'Run AI matching'}
              </Button>
            </div>
          )}

          <p className="rounded-control bg-brand-tint px-4 py-2.5 text-sm font-semibold text-brand-dark">
            Names and contact details are never sent to the AI.
          </p>

          <div aria-live="polite" className="flex flex-col gap-3 empty:hidden">
            {runError && (
              <p
                role="alert"
                className="rounded-control bg-danger-tint px-4 py-3 font-semibold text-danger"
              >
                {runError}
              </p>
            )}
            {ran?.run.message && (
              <p className="rounded-control bg-warn-tint px-4 py-3 font-semibold text-warn">
                {ran.run.message}
              </p>
            )}
            {ran && !ran.run.message && (
              <p className="rounded-control bg-ok-tint px-4 py-3 font-semibold text-ok">
                The AI scored {ran.run.candidates}{' '}
                {ran.run.candidates === 1 ? 'trainee' : 'trainees'} and suggests the best{' '}
                {ran.run.suggested}. Check the list before sending it.
              </p>
            )}
            {!canRun && (
              <p className="rounded-control bg-paper-2 px-4 py-3 text-muted">
                {sent.length
                  ? `This list was sent to ${request.companyName}, so it can't change.`
                  : `This request is ${request.status.toLowerCase()}, so matching is closed.`}
              </p>
            )}
          </div>

          {matches.length === 0 ? (
            <EmptyState
              title="No suggestions yet"
              message={
                canRun
                  ? 'Run AI matching to get a ranked list of trainees for this request.'
                  : 'Nobody was matched to this request.'
              }
            />
          ) : (
            <ol className="flex flex-col gap-3" aria-busy={running}>
              {matches.map((item, index) => (
                <MatchCard key={item.matchId} match={item} rank={index + 1} />
              ))}
            </ol>
          )}

          {matches.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-heading bg-paper px-6 py-4">
              <p className="text-lg font-bold text-heading">
                {canRun
                  ? `${suggested} suggested, ${request.developersNeeded} needed`
                  : `${sent.length} sent, ${request.developersNeeded} needed`}
              </p>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={asking}
        title="Run AI matching again?"
        confirmLabel="Run again"
        cancelLabel="Keep this list"
        onConfirm={() => void runMatching()}
        onCancel={() => setAsking(false)}
      >
        The new list replaces the current AI suggestions. Trainees you added or removed stay as they
        are.
      </ConfirmDialog>
    </div>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-semibold [overflow-wrap:anywhere]">{value}</dd>
    </div>
  )
}

// Owner: Mohammad. SCRUM-34, 35 and 36, design screen 18: the lead trainer runs AI matching on a
// hiring request, edits the ranked list (removes and puts back trainees, adds anyone the AI missed,
// reads each CV in a panel), then sends it to the employment officer from the bottom bar.
// /matching lists the requests to match; /matching/:requestId is one request.

import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { api, ApiError, errorMessage } from '../../api/client'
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
import { AddTraineeSearch } from './AddTraineeSearch'
import { AllTraineesPanel } from './AllTraineesPanel'
import { JobPanel } from './JobPanel'
import { MatchCard } from './MatchCard'
import {
  CAN_RUN,
  canChange,
  formatDate,
  toggleButtonId,
  type AddableTrainee,
  type Match,
  type MatchingList,
  type MatchingRun,
  NO_FILTERS,
  type TraineeFilters,
  type Notice,
  type SentList,
  sendNote,
  trainees,
} from './matchingTypes'
import { NoticeLine, SelectionBar } from './SelectionBar'
import { TraineeCvPanel } from './TraineeCvPanel'

export default function MatchingPage() {
  const { requestId } = useParams()
  // The key starts a fresh page for each request, so nothing from the last one stays
  return requestId ? <RequestMatching key={requestId} requestId={requestId} /> : <RequestsToMatch />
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

// How long a success message and the ring around a moved card stay
const NOTICE_MS = 8000
const HIGHLIGHT_MS = 2500
// The request's title, which gets the focus when the All trainees panel had to close
const TITLE_ID = 'matching-request-title'

// The CV panel: who is shown, and the list order when it opened, so Previous and Next don't jump
// when the lead removes someone from inside the panel
interface CvView {
  matchId: number
  order: number[]
}

// /matching/:requestId: the request summary, the run button, the add search, the ranked list,
// the CV panel and the bottom bar
function RequestMatching({ requestId }: { requestId: string }) {
  const loaded = useApi(
    (signal) =>
      api.get<{ data: MatchingList }>(`/hiring-requests/${requestId}/matches`, { signal }),
    [requestId],
  )
  // The answer of the last run or change replaces the loaded list until the page loads again
  const [edited, setEdited] = useState<MatchingList | null>(null)
  const [runInfo, setRunInfo] = useState<MatchingRun['run'] | null>(null)
  const [running, setRunning] = useState(false)
  const [asking, setAsking] = useState(false)
  const [runError, setRunError] = useState<string | null>(null)
  // The match being changed, or 'add' while a trainee is being added
  const [saving, setSaving] = useState<number | 'add' | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  // Goes up after every change, so the add search loads again without the trainees just added
  const [version, setVersion] = useState(0)
  const [highlighted, setHighlighted] = useState<number | null>(null)
  const [cv, setCv] = useState<CvView | null>(null)
  // SCRUM-102: the All trainees panel, and its filters, kept while the panel is closed
  const [browsing, setBrowsing] = useState(false)
  const [filters, setFilters] = useState<TraineeFilters>(NO_FILTERS)
  // The panel closed because the list was sent somewhere else: the focus goes to the title
  const focusTitle = useRef(false)
  // SCRUM-36: the send dialog, the send call, and why it failed (shown in the dialog)
  const [confirmingSend, setConfirmingSend] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  // One change at a time: the server answers each with the whole list, so answers can't cross
  const busy = useRef(false)
  // The card whose button gets the focus back after a change moves it to another group
  const focusAfter = useRef<number | null>(null)
  // Counts the messages, so each one gets its own id
  const noticeCount = useRef(0)

  // A success message goes away by itself; an error stays until it is closed or replaced
  useEffect(() => {
    if (!notice || notice.tone === 'error') return
    const timer = window.setTimeout(
      () => setNotice((current) => (current?.id === notice.id ? null : current)),
      NOTICE_MS,
    )
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (highlighted === null) return
    const timer = window.setTimeout(() => setHighlighted(null), HIGHLIGHT_MS)
    return () => window.clearTimeout(timer)
  }, [highlighted])

  useEffect(() => {
    if (!focusTitle.current) return
    document.getElementById(TITLE_ID)?.focus()
    focusTitle.current = false
  })

  // After a change from a card, its button moved with the card: put the focus back on it
  useEffect(() => {
    if (focusAfter.current === null) return
    document.getElementById(toggleButtonId(focusAfter.current))?.focus()
    focusAfter.current = null
  })

  const list = edited ?? loaded.data?.data

  if (!list) {
    return loaded.error ? (
      <ErrorState message={loaded.error} onRetry={loaded.reload} />
    ) : (
      <LoadingRows label="Loading the matching list" />
    )
  }

  const { request, matches, minRate } = list
  const canRun = CAN_RUN.includes(request.status)
  const aiSuggestions = matches.filter(
    (item) => item.source === 'AI' && item.status === 'Suggested',
  ).length
  const suggested = matches.filter((item) => item.status === 'Suggested').length
  const sent = matches.filter((item) => item.status !== 'Suggested' && item.status !== 'Removed')
  const working = running || saving !== null || sending

  // A new list from the server: the run, a change, or a reload after a clash
  function showList(next: MatchingList) {
    setEdited(next)
    setVersion((count) => count + 1)
  }

  function say(tone: Notice['tone'], text: string, undo?: () => void) {
    noticeCount.current += 1
    setNotice({ id: noticeCount.current, tone, text, undo })
  }

  // After a 404 or 409 the list changed somewhere else: show it as it is now. Gives the new list,
  // or null when there was no clash or it couldn't load.
  async function refreshAfterClash(caught: unknown): Promise<MatchingList | null> {
    if (!(caught instanceof ApiError) || (caught.status !== 409 && caught.status !== 404)) {
      return null
    }
    try {
      const fresh = (await api.get<{ data: MatchingList }>(`/hiring-requests/${requestId}/matches`))
        .data
      showList(fresh)
      return fresh
    } catch {
      // The message already on screen says what went wrong; the old list stays
      return null
    }
  }

  async function runMatching() {
    if (busy.current) return
    busy.current = true
    setAsking(false)
    setRunning(true)
    setRunError(null)
    setNotice(null)

    try {
      const answer = await api.post<{ data: MatchingRun }>(
        `/hiring-requests/${requestId}/matching/run`,
      )
      showList(answer.data)
      setRunInfo(answer.data.run)
    } catch (caught) {
      setRunError(errorMessage(caught))
    } finally {
      busy.current = false
      setRunning(false)
    }
  }

  // Removed takes the trainee off the list, Suggested puts them back. from says where the click
  // came from: a card gets the focus back, the CV panel keeps it.
  async function changeStatus(
    match: Match,
    status: 'Removed' | 'Suggested',
    from: 'card' | 'panel' | 'undo',
  ) {
    if (busy.current) return
    busy.current = true
    setSaving(match.matchId)

    try {
      const answer = await api.patch<{ data: MatchingList }>(`/matches/${match.matchId}`, {
        status,
      })
      if (from === 'card') focusAfter.current = match.matchId
      showList(answer.data)

      if (status === 'Removed') {
        say(
          'info',
          `Removed ${match.fullName} from the list.`,
          () => void changeStatus(match, 'Suggested', 'undo'),
        )
      } else {
        say('ok', `${match.fullName} is back on the list.`)
        setHighlighted(match.matchId)
      }
    } catch (caught) {
      say('error', errorMessage(caught))
      await refreshAfterClash(caught)
    } finally {
      busy.current = false
      setSaving(null)
    }
  }

  async function addTrainee(trainee: AddableTrainee): Promise<boolean> {
    if (busy.current) return false
    busy.current = true
    setSaving('add')

    try {
      const answer = await api.post<{ data: MatchingList }>(
        `/hiring-requests/${requestId}/matches`,
        { traineeId: trainee.traineeId },
      )
      showList(answer.data)
      const added = answer.data.matches.find((item) => item.traineeId === trainee.traineeId)
      setHighlighted(added?.matchId ?? null)
      say('ok', `Added ${trainee.fullName} to the list.`)
      return true
    } catch (caught) {
      say('error', errorMessage(caught))
      const fresh = await refreshAfterClash(caught)
      // Sent or closed meanwhile: nothing can be added, so the panel closes
      if (fresh && !CAN_RUN.includes(fresh.request.status) && browsing) {
        focusTitle.current = true
        setBrowsing(false)
      }
      return false
    } finally {
      busy.current = false
      setSaving(null)
    }
  }

  // The lead sends exactly the trainees the dialog shows. The server checks they are still the
  // Suggested ones, so a list changed meanwhile (another lead, another tab) is never sent.
  async function sendList(confirmed: number[]) {
    if (busy.current) return
    busy.current = true
    setSending(true)
    setSendError(null)

    try {
      const answer = await api.post<{ data: SentList }>(
        `/hiring-requests/${requestId}/matching/send`,
        { traineeIds: confirmed },
      )
      showList(answer.data)
      setConfirmingSend(false)
      say(
        'ok',
        `Sent ${trainees(answer.data.sent)} to the employment officer for ${answer.data.request.companyName}.`,
      )
    } catch (caught) {
      const fresh = await refreshAfterClash(caught)
      const stillOpen =
        fresh !== null &&
        CAN_RUN.includes(fresh.request.status) &&
        fresh.matches.some((item) => item.status === 'Suggested')

      if (stillOpen || fresh === null) {
        // The dialog now shows the list as it is: the lead checks the names and confirms again.
        // An error with no clash (a lost connection) stays in the dialog too.
        setSendError(errorMessage(caught))
      } else {
        // Sent somewhere else, closed, or nobody left to send: nothing to confirm here any more
        setConfirmingSend(false)
        say('error', errorMessage(caught))
      }
    } finally {
      busy.current = false
      setSending(false)
    }
  }

  // A new run replaces the AI suggestions, so the lead confirms first when there are some
  const startRun = () => (aiSuggestions ? setAsking(true) : void runMatching())

  // The places the company has, the spares in case one isn't accepted, and the ones taken out
  const active = matches.filter((item) => item.status !== 'Removed')
  const removed = matches.filter((item) => item.status === 'Removed')
  const groups = canRun
    ? [
        {
          title: 'Top picks',
          note: `The best fit for the ${request.developersNeeded} ${request.developersNeeded === 1 ? 'place' : 'places'}`,
          items: active.slice(0, request.developersNeeded),
        },
        {
          title: 'Backups',
          note: "In case a top pick isn't accepted",
          items: active.slice(request.developersNeeded),
        },
        { title: 'Removed', note: 'Taken off the list. Put them back any time.', items: removed },
      ]
    : [
        {
          title: 'Sent list',
          note: `What the employment officer took to ${request.companyName}`,
          items: active,
        },
        { title: 'Removed', note: 'Taken off the list before sending', items: removed },
      ]
  // The trainees the send dialog shows, in list order: exactly what goes to the server
  const toSend = active.filter((item) => item.status === 'Suggested')

  // The order the lead reads the list in, for the CV panel's Previous and Next
  const readingOrder = groups.flatMap((group) => group.items)

  // Only trainees not sent yet change, and only while the request is Open or Matching
  const changeable = (match: Match) => canRun && canChange(match)
  const flip = (match: Match) => (match.status === 'Removed' ? 'Suggested' : 'Removed')

  // The panel follows the live list: a trainee gone after a new run closes it
  const cvOrder = cv ? cv.order.filter((id) => matches.some((item) => item.matchId === id)) : []
  const cvMatch = cv ? matches.find((item) => item.matchId === cv.matchId) : undefined
  const cvIndex = cvMatch ? cvOrder.indexOf(cvMatch.matchId) : -1
  const openCv = (matchId: number) =>
    setCv({ matchId, order: readingOrder.map((item) => item.matchId) })
  const moveCv = (step: number) => {
    const next = cvOrder[cvIndex + step]
    if (cv && next !== undefined) setCv({ ...cv, matchId: next })
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link to="/matching" className="text-brand underline focus-visible:outline-2">
          AI matching
        </Link>{' '}
        / {request.companyName}
      </nav>

      <h2
        id={TITLE_ID}
        tabIndex={-1}
        className="text-2xl font-bold text-heading [overflow-wrap:anywhere] focus:outline-none"
      >
        {request.companyName}: {request.roleTitle}
      </h2>

      <div className="flex flex-wrap items-start gap-5">
        <JobPanel request={request} matches={matches} />

        <section
          aria-label="Ranked trainees"
          className="flex min-w-0 flex-[999_1_420px] flex-col gap-4"
        >
          <div className="flex flex-col gap-4 rounded-2xl border border-line bg-paper p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-0.5">
                <p className="font-bold text-heading">
                  {canRun
                    ? 'Suggest trainees'
                    : `${sent.length} sent, ${request.developersNeeded} needed`}
                </p>
                <p className="text-sm text-muted">
                  {canRun && 'Run AI matching, or add anyone yourself. '}
                  <span>Names and contact details are never sent to the AI.</span>
                </p>
              </div>
              {canRun && (
                <Button
                  variant={matches.length ? 'secondary' : 'primary'}
                  loading={running}
                  disabled={saving !== null}
                  onClick={startRun}
                >
                  {running
                    ? 'Reading the job description and profiles'
                    : aiSuggestions
                      ? 'Run AI matching again'
                      : 'Run AI matching'}
                </Button>
              )}
            </div>
            {canRun && (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <AddTraineeSearch
                    requestId={request.hiringRequestId}
                    version={version}
                    disabled={working}
                    onAdd={addTrainee}
                    minRate={minRate}
                  />
                </div>
                <Button
                  variant="secondary"
                  className="sm:mt-[27px] sm:flex-none"
                  disabled={running}
                  onClick={() => setBrowsing(true)}
                >
                  Browse all trainees
                </Button>
              </div>
            )}
          </div>

          <div aria-live="polite" className="flex flex-col gap-3 empty:hidden">
            {runError && (
              <p
                role="alert"
                className="rounded-control bg-danger-tint px-4 py-3 font-semibold text-danger"
              >
                {runError}
              </p>
            )}
            {runInfo?.message && (
              <p className="rounded-control bg-warn-tint px-4 py-3 font-semibold text-warn">
                {runInfo.message}
              </p>
            )}
            {runInfo && !runInfo.message && (
              <p className="rounded-control bg-ok-tint px-4 py-3 font-semibold text-ok">
                The AI scored {runInfo.candidates}{' '}
                {runInfo.candidates === 1 ? 'trainee' : 'trainees'} and suggests the best{' '}
                {runInfo.suggested}. Check the list before sending it.
              </p>
            )}
            {!canRun && (
              <p className="rounded-control bg-paper-2 px-4 py-3 text-muted">
                {sent.length
                  ? `This list was sent to the employment officer for ${request.companyName}, so it can't change.`
                  : `This request is ${request.status.toLowerCase()}, so matching is closed.`}
              </p>
            )}
          </div>

          {running && matches.length === 0 ? (
            <LoadingRows label="Reading the job description and profiles" />
          ) : matches.length === 0 ? (
            <EmptyState
              title="No suggestions yet"
              message={
                canRun
                  ? 'Run AI matching to get a ranked list, or add a trainee with the search above.'
                  : 'Nobody was matched to this request.'
              }
            />
          ) : (
            <div
              aria-busy={running}
              className={`flex flex-col gap-6 transition-opacity ${running ? 'opacity-50' : ''}`}
            >
              {groups
                .filter((group) => group.items.length > 0)
                .map((group) => {
                  // Ranks go on from one group to the next
                  const first = matches.indexOf(group.items[0])
                  return (
                    <section
                      key={group.title}
                      aria-label={group.title}
                      className="flex flex-col gap-3"
                    >
                      <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
                        <h3 className="font-bold text-heading">
                          {group.title}{' '}
                          <span className="font-normal text-muted">({group.items.length})</span>
                        </h3>
                        <p className="text-right text-sm text-muted">{group.note}</p>
                      </div>
                      <ol className="flex flex-col gap-3">
                        {group.items.map((item, index) => (
                          <MatchCard
                            key={item.matchId}
                            match={item}
                            rank={first + index + 1}
                            highlighted={highlighted === item.matchId}
                            minRate={minRate}
                            actions={{
                              onViewCv: () => openCv(item.matchId),
                              onToggle: changeable(item)
                                ? () => void changeStatus(item, flip(item), 'card')
                                : undefined,
                              busy: saving === item.matchId,
                              waiting: running || (saving !== null && saving !== item.matchId),
                            }}
                          />
                        ))}
                      </ol>
                    </section>
                  )
                })}
            </div>
          )}

          {canRun && matches.length > 0 && (
            <SelectionBar
              selected={suggested}
              needed={request.developersNeeded}
              notice={notice}
              undoBusy={working}
              onDismiss={() => setNotice(null)}
            >
              <Button
                variant="primary"
                className="sm:flex-none"
                disabled={suggested === 0 || working}
                onClick={() => {
                  setSendError(null)
                  setConfirmingSend(true)
                }}
              >
                Send list to employment officer
              </Button>
            </SelectionBar>
          )}
          {/* Without the bar (an empty or sent list), messages still show */}
          {!(canRun && matches.length > 0) && notice && (
            <NoticeLine notice={notice} undoBusy={working} onDismiss={() => setNotice(null)} />
          )}
        </section>
      </div>

      {cvMatch && cvIndex >= 0 && (
        <TraineeCvPanel
          requestId={request.hiringRequestId}
          match={cvMatch}
          position={{ index: cvIndex, count: cvOrder.length }}
          onPrevious={cvIndex > 0 ? () => moveCv(-1) : undefined}
          onNext={cvIndex < cvOrder.length - 1 ? () => moveCv(1) : undefined}
          onClose={() => setCv(null)}
          notice={notice}
          undoBusy={working}
          onDismissNotice={() => setNotice(null)}
          minRate={minRate}
          toggle={
            changeable(cvMatch)
              ? {
                  removed: cvMatch.status === 'Removed',
                  busy: saving === cvMatch.matchId,
                  waiting: running || (saving !== null && saving !== cvMatch.matchId),
                  onToggle: () => void changeStatus(cvMatch, flip(cvMatch), 'panel'),
                }
              : undefined
          }
        />
      )}

      {browsing && canRun && (
        <AllTraineesPanel
          requestId={request.hiringRequestId}
          companyName={request.companyName}
          filters={filters}
          onFiltersChange={setFilters}
          version={version}
          disabled={working}
          onAdd={addTrainee}
          notice={notice}
          undoBusy={working}
          onDismissNotice={() => setNotice(null)}
          onClose={() => setBrowsing(false)}
          minRate={minRate}
        />
      )}

      <ConfirmDialog
        open={confirmingSend}
        title={`Send ${trainees(toSend.length)} to the employment officer for ${request.companyName}?`}
        confirmLabel="Send list"
        cancelLabel="Keep editing"
        loading={sending}
        error={sendError}
        onConfirm={() => void sendList(toSend.map((item) => item.traineeId))}
        onCancel={() => setConfirmingSend(false)}
      >
        <div className="flex flex-col gap-3">
          <ol className="flex list-decimal flex-col gap-1 pl-5 font-semibold text-ink">
            {toSend.map((item) => (
              <li key={item.matchId} className="[overflow-wrap:anywhere]">
                {item.fullName}
                <span className="font-normal text-muted">
                  {item.source === 'Lead' ? ', added by lead' : ''}
                </span>
              </li>
            ))}
          </ol>
          <p
            className={
              toSend.length < request.developersNeeded ? 'font-semibold text-warn' : 'text-muted'
            }
          >
            {sendNote(toSend.length, request.developersNeeded)}
          </p>
          <p className="text-muted">
            {removed.length > 0 &&
              `The ${removed.length === 1 ? 'trainee' : `${removed.length} trainees`} you removed ${removed.length === 1 ? "isn't" : "aren't"} sent. `}
            After sending, the list can't change. The employment officer takes it to{' '}
            {request.companyName} and records each answer.
          </p>
        </div>
      </ConfirmDialog>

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

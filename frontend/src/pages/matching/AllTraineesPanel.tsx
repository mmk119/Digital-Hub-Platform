// "All trainees" (SCRUM-102): everyone the lead can still add to this request, best first, with
// filters for cohort, skill, attendance and never sent. The typed filters wait 250 ms, and the
// cohort choices come from everyone, so picking one never hides the others. Adding a trainee keeps
// the panel open and moves the focus to the next one, so the lead can add several in a row. The
// page keeps the filters, so closing the panel to look at the list and opening it again keeps them.

import { useEffect, useId, useRef, useState } from 'react'
import { api } from '../../api/client'
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  LoadingRows,
  SidePanel,
  Spinner,
} from '../../components'
import { useApi } from '../../hooks/useApi'
import {
  NO_FILTERS,
  cohortLabel,
  filterQuery,
  hasFilters,
  priorityLine,
  skillsJdFirst,
  trainees as traineeCount,
  type AddableList,
  type AddableTrainee,
  type Notice,
  type TraineeFilters,
} from './matchingTypes'
import { NoticeLine } from './SelectionBar'

const WAIT_MS = 250
// The BRD has no cap on a list; 200 covers every cohort the center runs at once
const LIMIT = 200
// Skills on each row, JD ones first; the count of the rest follows
const SHOWN_SKILLS = 5

const addButtonId = (traineeId: number) => `all-trainees-add-${traineeId}`

// The text as it was 250 ms ago, so each key doesn't send a request
function useSettled(value: string): string {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), WAIT_MS)
    return () => window.clearTimeout(timer)
  }, [value])
  return settled
}

export function AllTraineesPanel({
  requestId,
  companyName,
  filters,
  onFiltersChange,
  version,
  disabled,
  onAdd,
  notice,
  undoBusy,
  onDismissNotice,
  onClose,
  minRate,
}: {
  requestId: number
  companyName: string
  // The center's minimum, sent with the list: the attendance filter and the low flags use it
  minRate: number
  filters: TraineeFilters
  onFiltersChange: (filters: TraineeFilters) => void
  // Changes after every edit of the list, so the panel loads again without the trainees added
  version: number
  // Another change is being saved
  disabled: boolean
  // Resolves true when the trainee was added
  onAdd: (trainee: AddableTrainee) => Promise<boolean>
  notice: Notice | null
  undoBusy: boolean
  onDismissNotice: () => void
  onClose: () => void
}) {
  const searchId = useId()
  const countId = useId()
  const [adding, setAdding] = useState<number | null>(null)
  // Added here: hidden at once, before the list loads again
  const [added, setAdded] = useState<number[]>([])
  // The Add button to focus after an add, or 'search' when none is left
  const focusNext = useRef<number | 'search' | null>(null)
  // After a failed add: if that trainee's row goes when the list loads again (another lead added
  // them), the focus moves on instead of being lost with the row
  const focusIfGone = useRef<{ gone: number; next: number | 'search' } | null>(null)

  const search = useSettled(filters.search)
  const skill = useSettled(filters.skill)
  const applied = { ...filters, search, skill }
  const typing = search !== filters.search || skill !== filters.skill

  const loaded = useApi(
    (signal) =>
      api.get<{ data: AddableList }>(`/hiring-requests/${requestId}/trainees`, {
        query: filterQuery(applied, LIMIT, minRate),
        signal,
      }),
    [
      requestId,
      version,
      applied.search,
      applied.cohortId,
      applied.skill,
      applied.goodAttendance,
      applied.neverSent,
      minRate,
    ],
  )

  // After an add hid a row, its button went with it: move the focus on
  useEffect(() => {
    const focus = (next: number | 'search') =>
      document.getElementById(next === 'search' ? searchId : addButtonId(next))?.focus()
    if (focusNext.current !== null) {
      focus(focusNext.current)
      focusNext.current = null
    }
    const failed = focusIfGone.current
    if (failed && !document.getElementById(addButtonId(failed.gone))) {
      focus(failed.next)
      focusIfGone.current = null
    }
  })

  const data = loaded.data?.data
  const rows = (data?.trainees ?? []).filter((trainee) => !added.includes(trainee.traineeId))
  const filtered = hasFilters(filters)
  const updating = typing || (loaded.loading && data !== undefined)

  function change(next: Partial<TraineeFilters>) {
    onFiltersChange({ ...filters, ...next })
  }

  async function add(trainee: AddableTrainee) {
    if (adding !== null || disabled) return
    const index = rows.findIndex((row) => row.traineeId === trainee.traineeId)
    const next = rows[index + 1] ?? rows[index - 1]
    const after = next ? next.traineeId : 'search'
    setAdding(trainee.traineeId)
    focusIfGone.current = null
    const done = await onAdd(trainee)
    setAdding(null)
    if (done) {
      focusNext.current = after
      setAdded((ids) => [...ids, trainee.traineeId])
    } else {
      focusIfGone.current = { gone: trainee.traineeId, next: after }
    }
  }

  // A cohort picked before all its trainees were added stays a choice
  const cohorts = data?.cohorts ?? []
  const pickedGone =
    filters.cohortId !== '' &&
    !cohorts.some((cohort) => String(cohort.cohortId) === filters.cohortId)

  let count = ''
  if (data) {
    const total = Math.max(data.total - (data.trainees.length - rows.length), 0)
    count = filtered
      ? `${total} of ${traineeCount(data.matchable)} match`
      : `${traineeCount(data.matchable)} can be added`
    if (total > rows.length) count += `, the best ${rows.length} shown`
  }

  return (
    <SidePanel open title="All trainees" size="wide" onClose={onClose}>
      <div className="flex flex-col gap-5">
        <p className="text-muted">
          Everyone who can still be added for {companyName}, best fit first. Anyone you add joins
          the list as "Added by lead".
        </p>

        <form
          role="search"
          aria-label="Filter trainees"
          className="flex flex-col gap-4 rounded-2xl border border-line bg-paper-2 p-4"
          onSubmit={(event) => event.preventDefault()}
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor={searchId} className="text-[15px] font-semibold">
              Name or skill
            </label>
            <input
              id={searchId}
              className="input"
              type="search"
              autoComplete="off"
              maxLength={100}
              placeholder="ex: Bilal or React"
              value={filters.search}
              onChange={(event) => change({ search: event.target.value })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Cohort">
              {(props) => (
                <select
                  id={props.id}
                  className="input"
                  value={filters.cohortId}
                  onChange={(event) => change({ cohortId: event.target.value })}
                >
                  <option value="">All cohorts</option>
                  {cohorts.map((cohort) => (
                    <option key={cohort.cohortId} value={String(cohort.cohortId)}>
                      {cohortLabel(cohort)}
                    </option>
                  ))}
                  {pickedGone && <option value={filters.cohortId}>This cohort (0)</option>}
                </select>
              )}
            </Field>
            <Field label="Skill">
              {(props) => (
                <input
                  id={props.id}
                  className="input"
                  type="text"
                  autoComplete="off"
                  maxLength={50}
                  placeholder="ex: React"
                  value={filters.skill}
                  onChange={(event) => change({ skill: event.target.value })}
                />
              )}
            </Field>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                className="size-5 accent-brand"
                checked={filters.goodAttendance}
                onChange={(event) => change({ goodAttendance: event.target.checked })}
              />
              {minRate}% attendance or more
            </label>
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                className="size-5 accent-brand"
                checked={filters.neverSent}
                onChange={(event) => change({ neverSent: event.target.checked })}
              />
              Never sent to a company
            </label>
            {filtered && (
              <Button
                variant="quiet"
                className="ml-auto"
                onClick={() => onFiltersChange(NO_FILTERS)}
              >
                Clear filters
              </Button>
            )}
          </div>
        </form>

        <NoticeLine notice={notice} undoBusy={undoBusy} onDismiss={onDismissNotice} />

        {data && (
          <p
            id={countId}
            aria-live="polite"
            className="flex items-center gap-2 text-sm font-semibold text-muted"
          >
            {count}
            {updating && (
              <span className="flex items-center gap-1.5 font-normal">
                <Spinner /> Updating
              </span>
            )}
          </p>
        )}

        {loaded.error && !updating ? (
          <ErrorState message={loaded.error} onRetry={loaded.reload} />
        ) : !data ? (
          <LoadingRows label="Loading the trainees" />
        ) : data.matchable === 0 ? (
          <EmptyState
            title="Everyone who can be matched is on the list"
            message="There's nobody left to add for this request."
          />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No trainees match these filters"
            message="Try fewer filters, or another name or skill."
            action={
              filtered ? (
                <Button variant="secondary" onClick={() => onFiltersChange(NO_FILTERS)}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul
            aria-labelledby={countId}
            aria-busy={updating || undefined}
            className={`flex flex-col divide-y divide-line rounded-2xl border border-line ${updating ? 'opacity-70' : ''}`}
          >
            {rows.map((trainee) => (
              <Row
                key={trainee.traineeId}
                trainee={trainee}
                adding={adding === trainee.traineeId}
                disabled={disabled || (adding !== null && adding !== trainee.traineeId)}
                onAdd={() => void add(trainee)}
                minRate={minRate}
              />
            ))}
          </ul>
        )}
      </div>
    </SidePanel>
  )
}

function Row({
  trainee,
  adding,
  disabled,
  onAdd,
  minRate,
}: {
  trainee: AddableTrainee
  adding: boolean
  disabled: boolean
  onAdd: () => void
  minRate: number
}) {
  const low = trainee.attendanceRate !== null && trainee.attendanceRate < minRate
  const allSkills = skillsJdFirst(trainee.skills, trainee.jdSkills)
  const skills = allSkills.slice(0, SHOWN_SKILLS)
  const more = allSkills.length - skills.length
  const inJd = new Set(trainee.jdSkills.map((skill) => skill.toLowerCase()))

  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink [overflow-wrap:anywhere]">{trainee.fullName}</p>
        <p className="text-sm text-muted">
          Cohort {trainee.cohortNumber ?? '?'}
          {trainee.trackName ? `, ${trainee.trackName}` : ''}
          {' · '}
          {priorityLine(trainee)}
        </p>
        <p className="text-sm text-muted">
          <span className={low ? 'font-semibold text-danger' : ''}>
            {trainee.attendanceRate === null
              ? 'No attendance yet'
              : `${trainee.attendanceRate}% attendance`}
          </span>
          {' · '}
          {trainee.averageGrade === null
            ? 'no grades yet'
            : `average grade ${trainee.averageGrade}`}
        </p>
        {skills.length > 0 && (
          <p className="mt-2 flex flex-wrap items-center gap-1">
            {skills.map((skill) => {
              const jd = inJd.has(skill.toLowerCase())
              return (
                <span
                  key={skill}
                  className={`rounded-full px-2 py-0.5 text-xs ${jd ? 'bg-paper font-semibold text-brand-dark ring-1 ring-brand/30' : 'bg-paper-2 text-muted'}`}
                >
                  {skill}
                  {jd && ' '}
                  {jd && <span className="sr-only">(in the job description)</span>}
                </span>
              )
            })}
            {more > 0 && <span className="text-xs text-muted">+{more} more</span>}
          </p>
        )}
      </div>
      <Button
        id={addButtonId(trainee.traineeId)}
        variant="secondary"
        className="sm:flex-none"
        loading={adding}
        disabled={disabled}
        aria-label={`Add ${trainee.fullName} to the list`}
        onClick={onAdd}
      >
        {adding ? 'Adding' : 'Add to list'}
      </Button>
    </li>
  )
}

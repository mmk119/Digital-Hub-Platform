import { useState, type ReactNode } from 'react'
import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { Button, ErrorState, LoadingRows, StatusPill } from '../../components'
import { useApi } from '../../hooks/useApi'
import PlacementOutcomeForm from './PlacementOutcomeForm'
import type {
  MatchedTrainee,
  PlacementGroup,
  PlacementOverview,
  PlacementTrack,
  PlacementTrainee,
  WorkingTrainee,
} from './types'

const initialVisibleCount = 6

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function formatDate(value: string): string {
  return dateFormat.format(new Date(`${value.slice(0, 10)}T00:00:00Z`))
}

function cohortLabel(trainee: PlacementTrainee): string {
  return trainee.cohortNumber === null ? 'No cohort' : `Cohort ${trainee.cohortNumber}`
}

function TraineeCard({ trainee, children }: { trainee: PlacementTrainee; children?: ReactNode }) {
  return (
    <article className="min-w-0 space-y-2 rounded-xl border border-line bg-paper p-4">
      <h4 className="font-bold text-heading [overflow-wrap:anywhere]">{trainee.traineeName}</h4>

      <p className="text-sm text-muted">
        {cohortLabel(trainee)}
        {' · '}
        {trainee.tracks.length > 0
          ? trainee.tracks.map((track) => track.trackName).join(', ')
          : 'No tracks assigned'}
      </p>

      {children}
    </article>
  )
}

function MatchedCard({ trainee }: { trainee: MatchedTrainee }) {
  return (
    <TraineeCard trainee={trainee}>
      <p className="text-sm font-medium [overflow-wrap:anywhere]">{trainee.companyName}</p>

      <p className="text-sm text-muted">{trainee.roleTitle}</p>

      <p className="text-sm">Sent {formatDate(trainee.sentAt)}</p>

      <StatusPill status="Sent" tone="blue" />
    </TraineeCard>
  )
}

function WorkingCard({ trainee, onUpdate }: { trainee: WorkingTrainee; onUpdate: () => void }) {
  return (
    <TraineeCard trainee={trainee}>
      <p className="text-sm font-medium [overflow-wrap:anywhere]">{trainee.companyName}</p>

      <p className="text-sm text-muted">{trainee.roleTitle}</p>

      <p className="text-sm">Started {formatDate(trainee.startDate)}</p>

      {trainee.endDate && <p className="text-sm text-muted">Ended {formatDate(trainee.endDate)}</p>}

      <div>
        <StatusPill
          status={trainee.outcome}
          tone={trainee.outcome === 'InInternship' ? 'amber' : undefined}
        />
      </div>

      <Button
        variant="quiet"
        className="w-full"
        aria-label={`Update outcome for ${trainee.traineeName}`}
        onClick={onUpdate}
      >
        Update outcome
      </Button>
    </TraineeCard>
  )
}

interface BoardColumnProps<T> {
  title: string
  group: PlacementGroup<T>
  emptyMessage: string
  itemKey: (item: T) => number
  render: (item: T) => ReactNode
}

function BoardColumn<T>({ title, group, emptyMessage, itemKey, render }: BoardColumnProps<T>) {
  const [expanded, setExpanded] = useState(false)

  const visibleItems = expanded ? group.items : group.items.slice(0, initialVisibleCount)

  const hiddenCount = group.items.length - initialVisibleCount

  return (
    <section
      aria-label={title}
      className="min-w-0 space-y-3 rounded-2xl border border-line bg-paper-2 p-4"
    >
      <header className="flex items-center justify-between gap-2">
        <h3 className="text-base font-bold text-heading">{title}</h3>

        <span
          aria-label={`${group.count} cards`}
          className="rounded-full border border-line-strong bg-paper px-3 py-1 text-sm font-semibold text-muted"
        >
          {group.count}
        </span>
      </header>

      {group.items.length === 0 && (
        <p className="rounded-xl border border-dashed border-line-strong bg-paper p-5 text-center text-sm text-muted">
          {emptyMessage}
        </p>
      )}

      {visibleItems.map((item) => (
        <div key={itemKey(item)}>{render(item)}</div>
      ))}

      {hiddenCount > 0 && (
        <Button
          variant="quiet"
          aria-expanded={expanded}
          onClick={() => setExpanded((previous) => !previous)}
        >
          {expanded ? 'Show less' : `Show ${hiddenCount} more`}
        </Button>
      )}
    </section>
  )
}

export default function PlacementsPage() {
  const { user } = useAuth()

  const [cohortId, setCohortId] = useState('')
  const [trackId, setTrackId] = useState('')

  const [selected, setSelected] = useState<WorkingTrainee | null>(null)

  // Fetch the unfiltered board for the cohort filter options.
  const result = useApi(
    async (signal) => {
      const allRequest = api.get<{
        data: PlacementOverview
      }>('/placements/overview', { signal })

      const filteredRequest =
        cohortId || trackId
          ? api.get<{ data: PlacementOverview }>('/placements/overview', {
              signal,
              query: {
                cohortId: cohortId || undefined,
                trackId: trackId || undefined,
              },
            })
          : allRequest

      const [all, filtered, tracks] = await Promise.all([
        allRequest,
        filteredRequest,
        api.get<{ data: PlacementTrack[] }>('/tracks', { signal }),
      ])

      return {
        all: all.data,
        overview: filtered.data,
        tracks: tracks.data,
      }
    },
    [user?.userId, cohortId, trackId],
  )

  const allItems = result.data
    ? [
        ...result.data.all.notMatched.items,
        ...result.data.all.matched.items,
        ...result.data.all.working.items,
      ]
    : []

  const cohortOptions = new Map<number, number>()

  for (const trainee of allItems) {
    if (trainee.cohortId !== null && trainee.cohortNumber !== null) {
      cohortOptions.set(trainee.cohortId, trainee.cohortNumber)
    }
  }

  const cohorts = [...cohortOptions.entries()].sort(([, first], [, second]) => second - first)

  const overview = result.data?.overview
  const hasFilters = Boolean(cohortId || trackId)
  const filterKey = `${cohortId}:${trackId}`

  function clearFilters() {
    setCohortId('')
    setTrackId('')
  }

  function handleSaved() {
    setSelected(null)
    result.reload()
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-heading">Placement board</h2>

          <p className="mt-1 text-sm text-muted">Where every trainee stands</p>
        </div>

        {/* SCRUM-38: replace with ExportButton when the export API is ready. */}
        <Button variant="secondary" disabled title="Excel export will be available soon.">
          Export to Excel
        </Button>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex w-full flex-col gap-1.5 sm:w-48">
          <label htmlFor="placement-cohort" className="text-sm font-semibold">
            Cohort
          </label>

          <select
            id="placement-cohort"
            className="input"
            value={cohortId}
            onChange={(event) => setCohortId(event.target.value)}
          >
            <option value="">All cohorts</option>

            {cohorts.map(([id, number]) => (
              <option key={id} value={id}>
                Cohort {number}
              </option>
            ))}
          </select>
        </div>

        <div className="flex w-full flex-col gap-1.5 sm:w-56">
          <label htmlFor="placement-track" className="text-sm font-semibold">
            Track
          </label>

          <select
            id="placement-track"
            className="input"
            value={trackId}
            onChange={(event) => setTrackId(event.target.value)}
          >
            <option value="">All tracks</option>

            {result.data?.tracks.map((track) => (
              <option key={track.trackId} value={track.trackId}>
                {track.trackName}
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

      {result.loading ? (
        <LoadingRows label="Loading placements" />
      ) : result.error ? (
        <ErrorState message={result.error} onRetry={result.reload} />
      ) : overview ? (
        <div className="grid items-start gap-4 lg:grid-cols-3">
          <BoardColumn
            key={`not-matched:${filterKey}`}
            title="Not matched yet"
            group={overview.notMatched}
            emptyMessage="No unmatched trainees."
            itemKey={(item) => item.traineeId}
            render={(item) => <TraineeCard trainee={item} />}
          />

          <BoardColumn
            key={`matched:${filterKey}`}
            title="Matched, waiting for the company"
            group={overview.matched}
            emptyMessage="No trainees waiting for an answer."
            itemKey={(item) => item.matchId}
            render={(item) => <MatchedCard trainee={item} />}
          />

          <BoardColumn
            key={`working:${filterKey}`}
            title="Working"
            group={overview.working}
            emptyMessage="No placement records."
            itemKey={(item) => item.placementId}
            render={(item) => <WorkingCard trainee={item} onUpdate={() => setSelected(item)} />}
          />
        </div>
      ) : null}

      {selected && (
        <PlacementOutcomeForm
          key={selected.placementId}
          placement={selected}
          onClose={() => setSelected(null)}
          onSaved={handleSaved}
        />
      )}
    </section>
  )
}

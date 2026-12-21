// Owner: Mohammad. SCRUM-27, design screen 3: every cohort with its numbers, worked out by the API.
// The director creates cohorts here; the admin and trainers only read (a trainer sees their own).

import { useDeferredValue, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { Button, StatusPill, statusLabel, Table, type Column } from '../../components'
import { useApi } from '../../hooks/useApi'
import { CohortFormPanel } from './CohortFormPanel'
import {
  COHORT_STATUSES,
  cohortDates,
  cohortName,
  cohortTracks,
  percent,
  type Cohort,
  type CohortStatus,
  type Track,
} from './cohortTypes'

const columns: Column<Cohort>[] = [
  {
    key: 'cohortNumber',
    header: 'Name',
    hideLabelOnCard: true,
    render: (cohort) => (
      <Link
        to={`/cohorts/${cohort.cohortId}`}
        className="font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2"
      >
        {cohortName(cohort)}
      </Link>
    ),
  },
  { key: 'trackName', header: 'Track' },
  { key: 'dates', header: 'Dates', render: cohortDates },
  { key: 'status', header: 'Status', render: (cohort) => <StatusPill status={cohort.status} /> },
  { key: 'traineeCount', header: 'Trainees', align: 'right' },
  {
    key: 'leadTrainer',
    header: 'Lead trainer',
    render: (cohort) => cohort.leadTrainer ?? <span className="text-muted">No lead yet</span>,
  },
  {
    key: 'averageAttendance',
    header: 'Avg. attendance',
    align: 'right',
    render: (cohort) =>
      cohort.averageAttendance === null ? (
        <span className="text-muted">No data yet</span>
      ) : (
        percent(cohort.averageAttendance)
      ),
  },
]

export default function CohortsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const isDirector = user?.role === 'Director'
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<CohortStatus | ''>('')
  const [trackId, setTrackId] = useState('')
  const [creating, setCreating] = useState(false)

  const cohorts = useApi(
    (signal) =>
      api.get<{ data: Cohort[] }>('/cohorts', {
        signal,
        query: { status: status || undefined, trackId: trackId || undefined },
      }),
    [status, trackId],
  )
  const tracks = useApi((signal) => api.get<{ data: Track[] }>('/tracks', { signal }), [])

  // Only a few cohorts a year, so the search runs here: "4", "cohort 4" or a lead's name
  const searchText = useDeferredValue(search.trim().toLowerCase())
  const all = cohorts.data?.data
  const rows = all?.filter(
    (cohort) =>
      !searchText ||
      cohortName(cohort).toLowerCase().includes(searchText) ||
      cohort.leadTrainer?.toLowerCase().includes(searchText),
  )
  const inTraining = all?.filter((cohort) => cohort.status === 'InTraining').length ?? 0
  const nextNumber = Math.max(0, ...(all ?? []).map((cohort) => cohort.cohortNumber)) + 1

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* The top bar already says "Cohorts", so the page starts with the count */}
        <p className="text-[17px] font-semibold text-heading" aria-live="polite">
          {all
            ? `${all.length} ${all.length === 1 ? 'cohort' : 'cohorts'}, ${inTraining} in training now`
            : ' '}
        </p>
        {isDirector && <Button onClick={() => setCreating(true)}>Create cohort</Button>}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-60 flex-1 flex-col gap-1.5">
          <label htmlFor="cohort-search" className="text-sm font-semibold">
            Search
          </label>
          <input
            id="cohort-search"
            type="search"
            className="input"
            placeholder="Search by cohort or lead trainer"
            maxLength={100}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cohort-status" className="text-sm font-semibold">
            Status
          </label>
          <select
            id="cohort-status"
            className="input"
            value={status}
            onChange={(event) => setStatus(event.target.value as CohortStatus | '')}
          >
            <option value="">All statuses</option>
            {COHORT_STATUSES.map((option) => (
              <option key={option} value={option}>
                {statusLabel(option)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cohort-track" className="text-sm font-semibold">
            Track
          </label>
          <select
            id="cohort-track"
            className="input"
            value={trackId}
            onChange={(event) => setTrackId(event.target.value)}
          >
            <option value="">All tracks</option>
            {cohortTracks(tracks.data?.data).map((track) => (
              <option key={track.trackId} value={track.trackId}>
                {track.trackName}
              </option>
            ))}
          </select>
        </div>
      </div>

      <Table
        caption="Cohorts"
        columns={columns}
        rows={rows}
        rowKey={(cohort) => cohort.cohortId}
        loading={cohorts.loading && !all}
        error={cohorts.error}
        onRetry={cohorts.reload}
        empty={
          searchText || status || trackId
            ? {
                title: 'No cohorts match these filters',
                message: 'Try another number, status or track.',
              }
            : {
                title: 'No cohorts yet',
                message: isDirector
                  ? 'Create the first cohort, then assign its staff.'
                  : 'Cohorts you teach in show up here.',
              }
        }
      />

      {creating && (
        <CohortFormPanel
          cohort={null}
          suggestedNumber={nextNumber}
          onClose={() => setCreating(false)}
          onSaved={(cohort) =>
            navigate(`/cohorts/${cohort.cohortId}`, {
              state: { notice: `${cohortName(cohort)} is created. Assign its staff next.` },
            })
          }
        />
      )}
    </div>
  )
}

// Owner: Mohammad. SCRUM-103: every trainee with their attendance, matching status and work.
// The director and the admin see everyone, a trainer only their cohorts (the API decides).
// Each name opens the trainee's profile. The stipend column comes with SCRUM-101.

import { useDeferredValue, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import { StatusPill, statusLabel, Table, type Column } from '../../components'
import { useApi } from '../../hooks/useApi'
import { percent, type Cohort } from '../cohorts/cohortTypes'
import { MATCHING_STATUSES, type MatchingStatus, type TraineeListItem } from './types'

// The status select also has "Not working", which is every status but Working
type StatusChoice = MatchingStatus | 'NotWorking' | ''

const columns: Column<TraineeListItem>[] = [
  {
    key: 'fullName',
    header: 'Trainee',
    hideLabelOnCard: true,
    render: (trainee) => (
      <Link
        to={`/trainees/${trainee.userId}`}
        className="font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2"
      >
        {trainee.fullName}
      </Link>
    ),
  },
  {
    key: 'cohort',
    header: 'Cohort',
    // The enrollment status under it, so a dropped or graduated trainee never reads as in class
    render: (trainee) => (
      <span className="flex flex-col">
        <span>Cohort {trainee.cohortNumber}</span>
        <span className="text-sm text-muted">{statusLabel(trainee.status)}</span>
      </span>
    ),
  },
  {
    key: 'attendanceRate',
    header: 'Attendance',
    align: 'right',
    render: (trainee) =>
      trainee.attendanceRate === null ? (
        <span className="text-muted">No data yet</span>
      ) : (
        <span className={trainee.belowMinimum ? 'font-semibold text-danger' : ''}>
          {percent(trainee.attendanceRate)}
          {trainee.belowMinimum && <span className="sr-only">, under the minimum</span>}
        </span>
      ),
  },
  {
    key: 'absenceRate',
    header: 'Absence',
    align: 'right',
    render: (trainee) =>
      trainee.absenceRate === null ? (
        <span className="text-muted">No data yet</span>
      ) : (
        percent(trainee.absenceRate)
      ),
  },
  {
    key: 'matchingStatus',
    header: 'Matching',
    render: (trainee) => <StatusPill status={trainee.matchingStatus} />,
  },
  {
    key: 'company',
    header: 'Company',
    render: (trainee) => trainee.company ?? <span className="text-muted">None</span>,
  },
]

// The status select turned into the API's filters
function statusQuery(choice: StatusChoice) {
  if (choice === 'NotWorking') {
    return { working: 'false' }
  }
  return { matchingStatus: choice || undefined }
}

export default function TraineesPage() {
  const [search, setSearch] = useState('')
  const [cohortId, setCohortId] = useState('')
  const [status, setStatus] = useState<StatusChoice>('')
  const [underMinimum, setUnderMinimum] = useState(false)

  // Typing stays smooth: the list catches up with the search box a moment later
  const searchText = useDeferredValue(search.trim())

  const trainees = useApi(
    (signal) =>
      api.get<{ data: TraineeListItem[]; minRate: number }>('/trainees', {
        signal,
        query: {
          search: searchText || undefined,
          cohortId: cohortId || undefined,
          underMinimum: underMinimum ? 'true' : undefined,
          ...statusQuery(status),
        },
      }),
    [searchText, cohortId, status, underMinimum],
  )

  // The cohorts this person can see, for the filter; a trainer gets only theirs
  const cohorts = useApi((signal) => api.get<{ data: Cohort[] }>('/cohorts', { signal }), [])

  const rows = trainees.data?.data
  // The minimum in Settings, sent with the list, so the words match the red flags
  const minRate = trainees.data?.minRate
  const underLabel =
    minRate === undefined ? 'Under the attendance minimum' : `Under ${minRate}% attendance`
  const filtered = Boolean(searchText || cohortId || status || underMinimum)
  const below = rows?.filter((trainee) => trainee.belowMinimum).length ?? 0
  const working = rows?.filter((trainee) => trainee.matchingStatus === 'Working').length ?? 0

  function clearFilters() {
    setSearch('')
    setCohortId('')
    setStatus('')
    setUnderMinimum(false)
  }

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {/* The top bar already says "Trainees", so the page starts with the count */}
      <p className="text-[17px] font-semibold text-heading" aria-live="polite">
        {rows
          ? `${rows.length} ${rows.length === 1 ? 'trainee' : 'trainees'}, ${working} working, ${below} under ${minRate}%`
          : ' '}
      </p>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-60 flex-1 flex-col gap-1.5">
          <label htmlFor="trainees-search" className="text-sm font-semibold">
            Search
          </label>
          <input
            id="trainees-search"
            type="search"
            className="input"
            placeholder="Search by name or email"
            maxLength={100}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="trainees-cohort" className="text-sm font-semibold">
            Cohort
          </label>
          <select
            id="trainees-cohort"
            className="input"
            value={cohortId}
            onChange={(event) => setCohortId(event.target.value)}
          >
            <option value="">All cohorts</option>
            {cohorts.data?.data.map((cohort) => (
              <option key={cohort.cohortId} value={cohort.cohortId}>
                Cohort {cohort.cohortNumber}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="trainees-status" className="text-sm font-semibold">
            Matching status
          </label>
          <select
            id="trainees-status"
            className="input"
            value={status}
            onChange={(event) => setStatus(event.target.value as StatusChoice)}
          >
            <option value="">All statuses</option>
            {MATCHING_STATUSES.map((option) => (
              <option key={option} value={option}>
                {statusLabel(option)}
              </option>
            ))}
            <option value="NotWorking">Not working</option>
          </select>
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[15px] font-semibold">
          <input
            type="checkbox"
            className="size-5 accent-brand"
            checked={underMinimum}
            onChange={(event) => setUnderMinimum(event.target.checked)}
          />
          {underLabel}
        </label>
      </div>

      <Table
        caption="Trainees"
        columns={columns}
        rows={rows}
        rowKey={(trainee) => trainee.userId}
        loading={trainees.loading && !rows}
        error={trainees.error}
        onRetry={trainees.reload}
        empty={
          filtered
            ? {
                title: 'No trainees match these filters',
                message: 'Try another name, cohort or status.',
                action: (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="cursor-pointer font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2"
                  >
                    Clear the filters
                  </button>
                ),
              }
            : {
                title: 'No trainees yet',
                message: 'Trainees show up here once they are added to a cohort.',
              }
        }
      />
    </div>
  )
}

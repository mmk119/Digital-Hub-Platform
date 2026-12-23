// Owner: Mohammad. SCRUM-27, design screen 4: one cohort, its trainees and its staff in folder tabs.
// The director edits the cohort and assigns or removes staff. The director and the admin add
// trainees to a cohort that isn't closed. Trainers only read.

import { useDeferredValue, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { api, ApiError, errorMessage } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingRows,
  StatusPill,
  statusLabel,
  Table,
  type Column,
} from '../../components'
import { useApi } from '../../hooks/useApi'
import { AddTraineePanel } from './AddTraineePanel'
import { AssignStaffPanel } from './AssignStaffPanel'
import { CohortFormPanel } from './CohortFormPanel'
import {
  ENROLLMENT_STATUSES,
  POSITION_LABELS,
  cohortDates,
  cohortName,
  initials,
  percent,
  type CohortDetail,
  type CohortStaffMember,
  type CohortTrainee,
  type EnrollmentStatus,
} from './cohortTypes'

const TABS = ['Trainees', 'Staff'] as const
type Tab = (typeof TABS)[number]

function Person({ fullName }: { fullName: string }) {
  return (
    <span className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-tint text-[15px] font-bold text-accent-ink"
      >
        {initials(fullName)}
      </span>
      <span className="font-semibold">{fullName}</span>
    </span>
  )
}

// The minimum comes with the cohort, so the flag matches every other page
const traineeColumns = (minRate: number): Column<CohortTrainee>[] => [
  {
    key: 'fullName',
    header: 'Trainee',
    hideLabelOnCard: true,
    render: (trainee) => <Person fullName={trainee.fullName} />,
  },
  {
    key: 'status',
    header: 'Enrollment status',
    render: (trainee) => <StatusPill status={trainee.status} />,
  },
  {
    key: 'attendanceRate',
    header: 'Attendance',
    align: 'right',
    render: (trainee) =>
      trainee.attendanceRate === null ? (
        <span className="text-muted">No data yet</span>
      ) : (
        <span className={trainee.attendanceRate < minRate ? 'font-semibold text-danger' : ''}>
          {percent(trainee.attendanceRate)}
        </span>
      ),
  },
  {
    key: 'profile',
    header: 'Profile',
    render: (trainee) => (
      <Link
        to={`/trainees/${trainee.userId}`}
        className="font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2"
        aria-label={`View ${trainee.fullName}'s profile`}
      >
        View profile
      </Link>
    ),
  },
]

// The attendance line under the trainees, ex: "1 trainee is below the 80% minimum: ..."
function attendanceSummary(cohort: CohortDetail): string | null {
  if (cohort.averageAttendance === null) {
    return null
  }

  const active = cohort.trainees.filter((trainee) => trainee.status !== 'Dropped')
  const below = active.filter(
    (trainee) => trainee.attendanceRate !== null && trainee.attendanceRate < cohort.minRate,
  )
  // Only excused days, or none recorded yet: no rate, so not "at or above" the minimum either
  const noRate = active.filter((trainee) => trainee.attendanceRate === null)
  const parts = [`Average attendance is ${cohort.averageAttendance}%.`]

  if (below.length === 0) {
    parts.push(
      noRate.length === 0
        ? `Every trainee is at or above the ${cohort.minRate}% minimum.`
        : `Every trainee with a rate is at or above the ${cohort.minRate}% minimum.`,
    )
  } else {
    const names = below.map((trainee) => `${trainee.fullName} at ${trainee.attendanceRate}%`)
    const count = below.length === 1 ? '1 trainee is' : `${below.length} trainees are`
    parts.push(`${count} below the ${cohort.minRate}% minimum: ${names.join(', ')}.`)
  }

  if (noRate.length > 0) {
    const count = noRate.length === 1 ? '1 trainee has' : `${noRate.length} trainees have`
    const names = noRate.map((trainee) => trainee.fullName).join(', ')
    parts.push(`${count} no rate yet: ${names}.`)
  }

  return parts.join(' ')
}

export default function CohortDetailPage() {
  const { cohortId } = useParams()
  const location = useLocation()
  const { user } = useAuth()
  const isDirector = user?.role === 'Director'

  const [tab, setTab] = useState<Tab>('Trainees')
  const [notice, setNotice] = useState<string | null>(
    (location.state as { notice?: string } | null)?.notice ?? null,
  )
  const [panel, setPanel] = useState<'edit' | 'assign' | 'addTrainee' | null>(null)
  const [removing, setRemoving] = useState<CohortStaffMember | null>(null)
  const [removeSaving, setRemoveSaving] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [enrollment, setEnrollment] = useState<EnrollmentStatus | ''>('')
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  const detail = useApi(
    async (signal) => {
      try {
        const path = `/cohorts/${encodeURIComponent(cohortId ?? '')}`
        return (await api.get<{ data: CohortDetail }>(path, { signal })).data
      } catch (error) {
        // Another trainer's cohort answers 404 too, so it reads the same as a missing one
        if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
          return null
        }
        throw error
      }
    },
    [cohortId],
  )

  const searchText = useDeferredValue(search.trim().toLowerCase())
  const cohort = detail.data

  if (detail.loading && cohort === undefined) {
    return <LoadingRows label="Loading cohort" />
  }

  if (detail.error && !cohort) {
    return <ErrorState message={detail.error} onRetry={detail.reload} />
  }

  if (!cohort) {
    return (
      <EmptyState
        title="Cohort not found"
        message="It may not exist, or it isn't one of your cohorts."
        action={
          <Link to="/cohorts" className="text-brand underline focus-visible:outline-2">
            Back to cohorts
          </Link>
        }
      />
    )
  }

  const name = cohortName(cohort)
  const trainees = cohort.trainees.filter(
    (trainee) =>
      (!enrollment || trainee.status === enrollment) &&
      (!searchText || trainee.fullName.toLowerCase().includes(searchText)),
  )
  const summary = attendanceSummary(cohort)
  // Same rule as POST /api/trainees: director or admin, and never into a closed cohort
  const canAddTrainees =
    (user?.role === 'Director' || user?.role === 'Admin') && cohort.status !== 'Closed'

  function saved(message: string) {
    setPanel(null)
    setNotice(message)
    detail.reload()
  }

  async function removeStaff() {
    if (!removing || !cohort) {
      return
    }

    setRemoveSaving(true)
    setRemoveError(null)

    try {
      await api.delete(`/cohorts/${cohort.cohortId}/staff/${removing.cohortStaffId}`)
      setRemoving(null)
      saved(`${removing.fullName} is no longer on ${removing.trackName} in ${name}.`)
    } catch (caught) {
      setRemoveError(errorMessage(caught))
    } finally {
      setRemoveSaving(false)
    }
  }

  // Left and right arrows move between the tabs, like any tab list
  function onTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (step) {
      const next = (index + step + TABS.length) % TABS.length
      setTab(TABS[next])
      tabRefs.current[next]?.focus()
    }
  }

  const staffColumns: Column<CohortStaffMember>[] = [
    {
      key: 'fullName',
      header: 'Name',
      hideLabelOnCard: true,
      render: (member) => <Person fullName={member.fullName} />,
    },
    { key: 'trackName', header: 'Track' },
    { key: 'position', header: 'Role', render: (member) => POSITION_LABELS[member.position] },
    ...(isDirector
      ? [
          {
            key: 'remove',
            header: 'Actions',
            render: (member: CohortStaffMember) => (
              <Button
                variant="quiet"
                aria-label={`Remove ${member.fullName} from ${member.trackName}`}
                onClick={() => {
                  setNotice(null)
                  setRemoveError(null)
                  setRemoving(member)
                }}
              >
                Remove
              </Button>
            ),
          },
        ]
      : []),
  ]

  const assignButton = (variant: 'primary' | 'secondary') => (
    <Button
      variant={variant}
      onClick={() => {
        setNotice(null)
        setPanel('assign')
      }}
    >
      Assign staff
    </Button>
  )

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link to="/cohorts" className="text-brand underline focus-visible:outline-2">
          Cohorts
        </Link>{' '}
        / {name}
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-bold text-heading">{name}</h2>
          <p className="text-muted">
            {cohortDates(cohort)}. {cohort.trackName} cohort.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <StatusPill status={cohort.status} />
          {isDirector && (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setNotice(null)
                  setPanel('edit')
                }}
              >
                Edit cohort
              </Button>
              {assignButton('secondary')}
            </>
          )}
        </div>
      </div>

      {notice && (
        <p
          role="status"
          className="rounded-control border border-ok/30 bg-ok-tint px-4 py-3 font-semibold text-ok"
        >
          {notice}
        </p>
      )}

      <div>
        <div role="tablist" aria-label={`${name} sections`} className="flex gap-1 pl-2">
          {TABS.map((item, index) => {
            const active = item === tab
            return (
              <button
                key={item}
                ref={(element) => {
                  tabRefs.current[index] = element
                }}
                type="button"
                role="tab"
                id={`cohort-tab-${item}`}
                aria-selected={active}
                aria-controls={`cohort-panel-${item}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setTab(item)}
                onKeyDown={(event) => onTabKey(event, index)}
                className={`-mb-px cursor-pointer rounded-t-[14px] border border-b-0 border-line px-5 text-[15px] font-semibold focus-visible:outline-2 ${
                  active
                    ? 'relative z-10 min-h-12 bg-paper text-ink'
                    : 'min-h-11 bg-paper-2 text-muted'
                }`}
              >
                {item}
                <span className="sr-only">
                  {item === 'Trainees' ? `, ${cohort.trainees.length}` : `, ${cohort.staff.length}`}
                </span>
              </button>
            )
          })}
        </div>

        <div
          role="tabpanel"
          id={`cohort-panel-${tab}`}
          aria-labelledby={`cohort-tab-${tab}`}
          className="flex flex-col gap-5 rounded-card border border-line bg-paper p-4 sm:p-6"
        >
          {tab === 'Trainees' ? (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex min-w-60 flex-1 flex-col gap-1.5">
                  <label htmlFor="cohort-trainee-search" className="text-sm font-semibold">
                    Search
                  </label>
                  <input
                    id="cohort-trainee-search"
                    type="search"
                    className="input"
                    placeholder="Search trainees by name"
                    maxLength={100}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cohort-enrollment" className="text-sm font-semibold">
                    Enrollment status
                  </label>
                  <select
                    id="cohort-enrollment"
                    className="input"
                    value={enrollment}
                    onChange={(event) => setEnrollment(event.target.value as EnrollmentStatus | '')}
                  >
                    <option value="">All statuses</option>
                    {ENROLLMENT_STATUSES.map((option) => (
                      <option key={option} value={option}>
                        {statusLabel(option)}
                      </option>
                    ))}
                  </select>
                </div>
                {canAddTrainees && (
                  <Button
                    onClick={() => {
                      setNotice(null)
                      setPanel('addTrainee')
                    }}
                  >
                    Add trainee
                  </Button>
                )}
              </div>

              <Table
                caption={`${name} trainees`}
                columns={traineeColumns(cohort.minRate)}
                rows={trainees}
                rowKey={(trainee) => trainee.enrollmentId}
                empty={
                  cohort.trainees.length
                    ? { title: 'No trainees match these filters', message: 'Try another name.' }
                    : {
                        title: 'No trainees yet',
                        message: canAddTrainees
                          ? 'Add each accepted trainee with Add trainee.'
                          : 'Trainees join this cohort once they are accepted.',
                      }
                }
              />

              {summary && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-paper-2 px-4 py-3">
                  <p>{summary}</p>
                  <Link
                    to="/register"
                    className="font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2"
                  >
                    Open the attendance register
                  </Link>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-lg font-bold text-heading">
                  {cohort.staff.length === 1
                    ? '1 staff member'
                    : `${cohort.staff.length} staff members`}
                </h3>
                {isDirector && assignButton('primary')}
              </div>

              <Table
                caption={`${name} staff`}
                columns={staffColumns}
                rows={cohort.staff}
                rowKey={(member) => member.cohortStaffId}
                empty={{
                  title: 'No staff yet',
                  message: isDirector
                    ? 'Assign a lead trainer first, then the instructors.'
                    : 'The director assigns the staff.',
                }}
              />
            </>
          )}
        </div>
      </div>

      {panel === 'edit' && (
        <CohortFormPanel
          cohort={cohort}
          onClose={() => setPanel(null)}
          onSaved={() => saved('Changes saved.')}
        />
      )}

      {panel === 'addTrainee' && (
        <AddTraineePanel
          cohort={cohort}
          onClose={() => setPanel(null)}
          onSaved={(message) => {
            // Clear the filters so the new trainee is in the list
            setSearch('')
            setEnrollment('')
            saved(message)
          }}
        />
      )}

      {panel === 'assign' && (
        <AssignStaffPanel
          cohort={cohort}
          onClose={() => setPanel(null)}
          onSaved={(_cohort, message) => saved(message)}
        />
      )}

      <ConfirmDialog
        open={removing !== null}
        title={`Remove ${removing?.fullName ?? ''} from ${name}?`}
        confirmLabel="Remove from cohort"
        cancelLabel="Keep them"
        danger
        loading={removeSaving}
        error={removeError}
        onConfirm={removeStaff}
        onCancel={() => setRemoving(null)}
      >
        They stop teaching {removing?.trackName} in this cohort. Their account and past attendance
        stay.
      </ConfirmDialog>
    </div>
  )
}

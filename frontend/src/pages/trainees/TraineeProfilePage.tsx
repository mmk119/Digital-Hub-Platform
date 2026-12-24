import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { api, ApiError } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { Button, EmptyState, ErrorState, LoadingRows, StatusPill } from '../../components'
import { useApi } from '../../hooks/useApi'
import { EnrollmentStatusPanel } from './EnrollmentStatusPanel'
import { ProfileDetails } from './ProfileDetails'
import { TraineeSummary } from './TraineeSummary'
import type { TraineeProfile } from './types'
import { StipendCard } from '../stipend/StipendCard'

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function enrollmentDates(joinedAt: string, leftAt: string | null) {
  const start = new Date(joinedAt)
  if (!leftAt) return `${dateFormat.format(start)} to now`
  const end = new Date(leftAt)
  const joined = start.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: start.getUTCFullYear() === end.getUTCFullYear() ? undefined : 'numeric',
    timeZone: 'UTC',
  })
  return `${joined} to ${dateFormat.format(end)}`
}

export default function TraineeProfilePage() {
  const { traineeId } = useParams()
  const { user } = useAuth()
  const [changing, setChanging] = useState(false)
  // Kept with the trainee it is about, so it doesn't follow you to another profile
  const [notice, setNotice] = useState<{ traineeId: string; text: string } | null>(null)
  const profile = useApi(
    async (signal) => {
      try {
        const path = `/trainees/${encodeURIComponent(traineeId ?? '')}`
        return await api.get<{ data: TraineeProfile }>(path, { signal })
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null
        throw error
      }
    },
    [traineeId],
  )

  // A reload of the same trainee (after a status change) keeps the page on screen
  if (profile.loading && String(profile.data?.data.userId) !== traineeId) {
    return <LoadingRows label="Loading trainee profile" />
  }
  if (profile.error && !profile.data) {
    return <ErrorState message={profile.error} onRetry={profile.reload} />
  }
  const trainee = profile.data?.data
  if (!trainee) {
    return (
      <EmptyState
        title="Trainee not found"
        action={
          <Link to="/cohorts" className="text-brand underline focus-visible:outline-2">
            Back to cohorts
          </Link>
        }
      />
    )
  }

  const { fullName, enrollmentHistory } = trainee
  const active = enrollmentHistory.find(
    (item) => item.status === 'Enrolled' || item.status === 'InTraining',
  )
  const current = active ?? enrollmentHistory[0]
  // Same rule as PATCH /api/trainees/:id/enrollment: director or admin, active enrollment only
  const canChangeStatus = (user?.role === 'Director' || user?.role === 'Admin') && Boolean(active)
  const names = fullName.trim().split(/\s+/)
  const initials =
    (names[0]?.charAt(0) ?? '') + (names.length > 1 ? (names.at(-1)?.charAt(0) ?? '') : '')
  const skills = [
    ...new Set(
      trainee.skills
        ?.split(',')
        .map((skill) => skill.trim())
        .filter(Boolean),
    ),
  ]

  return (
    <div className="min-w-0 max-w-[1200px] space-y-6 text-ink [overflow-wrap:anywhere]">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        {current && (
          <Link
            className="text-brand underline focus-visible:outline-2"
            to={`/cohorts/${current.cohortId}`}
          >
            Cohort {current.cohortNumber}
          </Link>
        )}
        {current && ' / '}
        <span aria-current="page">{fullName}</span>
      </nav>
      {notice && notice.traineeId === traineeId && (
        <p
          role="status"
          className="rounded-control border border-ok/30 bg-ok-tint px-4 py-3 font-semibold text-ok"
        >
          {notice.text}
        </p>
      )}
      <header className="grid gap-6 rounded-2xl border border-line bg-paper p-4 sm:p-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex min-w-0 flex-wrap items-start gap-5 sm:flex-nowrap">
          <span
            aria-hidden="true"
            className="grid size-20 shrink-0 place-items-center rounded-full bg-accent-tint text-3xl font-bold text-accent-ink"
          >
            {initials.toUpperCase()}
          </span>
          <div className="min-w-0 space-y-2">
            <h2 className="text-2xl font-bold text-heading sm:text-[26px]">{fullName}</h2>
            {current && (
              <div className="flex flex-wrap items-center gap-2 text-muted">
                Cohort {current.cohortNumber} · <StatusPill status={current.status} />
                {canChangeStatus && (
                  <Button
                    variant="quiet"
                    onClick={() => {
                      setNotice(null)
                      setChanging(true)
                    }}
                  >
                    Change status
                  </Button>
                )}
              </div>
            )}
            {skills.length ? (
              <ul aria-label="Skills" className="flex flex-wrap gap-2">
                {skills.map((skill) => (
                  <li
                    className="rounded-full border border-line bg-paper-2 px-3 py-1 text-sm"
                    key={skill}
                  >
                    {skill}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No skills added yet.</p>
            )}
          </div>
        </div>
        <section>
          <h2 className="mb-2 font-bold text-heading">Enrollment history</h2>
          {!enrollmentHistory.length && <p className="text-muted">No enrollments yet.</p>}
          <ul className="space-y-2">
            {[...enrollmentHistory].reverse().map((item) => (
              <li
                key={item.enrollmentId}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  Cohort {item.cohortNumber}
                  <p className="text-sm text-muted">
                    {enrollmentDates(item.joinedAt, item.leftAt)}
                  </p>
                </div>
                <StatusPill status={item.status} />
              </li>
            ))}
          </ul>
        </section>
      </header>
      <TraineeSummary trainee={trainee} />
      <StipendCard key={`stipend-${trainee.userId}`} traineeId={trainee.userId} />
      <ProfileDetails key={trainee.userId} trainee={trainee} />
      {changing && active && (
        <EnrollmentStatusPanel
          traineeId={trainee.userId}
          fullName={fullName}
          enrollment={active}
          onClose={() => setChanging(false)}
          onSaved={(message) => {
            setChanging(false)
            setNotice({ traineeId: String(trainee.userId), text: message })
            profile.reload()
          }}
        />
      )}
    </div>
  )
}

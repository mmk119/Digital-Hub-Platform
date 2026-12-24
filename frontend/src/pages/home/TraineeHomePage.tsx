// SCRUM-39: the signed-in trainee's home, based on design screen 20.
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { ErrorState, LoadingRows, StatusPill } from '../../components'
import { useApi } from '../../hooks/useApi'
import { Motif } from '../overview/OverviewSections'
import { beirutHour, greeting } from '../overview/overviewTypes'
import type { TraineeHome } from './types'
import { StipendCard } from '../stipend/StipendCard'

function HomeCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className="min-w-0 space-y-4 rounded-card border border-line bg-paper p-5 sm:p-6"
    >
      <h3 className="text-xl font-bold text-heading">{title}</h3>
      {children}
    </section>
  )
}

function AttendanceRate({ rate, minRate }: Pick<TraineeHome, 'rate' | 'minRate'>) {
  const isLow = rate !== null && rate < minRate
  const threshold = Math.max(0, Math.min(100, minRate))
  const value = rate === null ? 0 : Math.max(0, Math.min(100, rate))

  return (
    <>
      <p className={`text-3xl font-bold ${isLow ? 'text-danger' : 'text-heading'}`}>
        {rate === null ? 'No data yet' : `${rate}%`}
      </p>
      {rate !== null && (
        <div className="relative pb-6">
          <div
            role="progressbar"
            aria-label="My attendance rate"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={rate}
            aria-valuetext={`${rate}%, minimum ${minRate}%`}
            className="relative h-3 rounded-full border border-line bg-paper-2"
          >
            <div
              className={`h-full rounded-full ${isLow ? 'bg-danger' : 'bg-accent'}`}
              style={{ width: `${value}%` }}
            />
            <span
              aria-hidden="true"
              className="absolute top-[-5px] h-5 w-0.5 -translate-x-1/2 bg-heading"
              style={{ left: `${threshold}%` }}
            />
          </div>
          <p className="mt-2 text-right text-sm text-muted">{minRate}% minimum</p>
        </div>
      )}
      {rate === null ? (
        <p className="text-sm text-muted">Your rate will appear once attendance is recorded.</p>
      ) : isLow ? (
        <p className="text-sm font-semibold text-danger">
          Your attendance is below the minimum of {minRate}%.
        </p>
      ) : (
        <p className="text-sm text-muted">You are meeting the minimum. Keep it up.</p>
      )}
    </>
  )
}

function PlacementStatus({ placement }: Pick<TraineeHome, 'placement'>) {
  const stages = {
    NotMatched: {
      label: 'Not matched yet',
      tone: 'grey',
      note: 'No current company match or placement.',
    },
    Matched: {
      label: 'Matched, waiting',
      tone: 'amber',
      note: "Waiting for the company's answer.",
    },
    Working: { label: 'Working now', tone: 'green', note: 'You have an active placement.' },
    Finished: { label: 'Placement finished', tone: 'grey', note: 'Your placement has ended.' },
  } as const
  const stage = stages[placement.stage]

  return (
    <>
      <StatusPill tone={stage.tone}>{stage.label}</StatusPill>
      {placement.companyName && (
        <p className="font-semibold text-heading [overflow-wrap:anywhere]">
          {placement.companyName}
        </p>
      )}
      <p className="text-sm text-muted">{stage.note}</p>
    </>
  )
}

export default function TraineeHomePage() {
  const { user } = useAuth()
  const result = useApi(
    (signal) => api.get<{ data: TraineeHome }>('/me/home', { signal }),
    [user?.userId],
  )
  const data = result.data?.data

  if (result.loading) return <LoadingRows rows={4} columns={2} label="Loading trainee home" />
  if (result.error || !data) {
    return (
      <ErrorState
        title="We couldn't load your home"
        message={result.error ?? 'Your home data is not available yet.'}
        onRetry={result.reload}
      />
    )
  }

  const firstName = data.fullName.trim().split(/\s+/)[0]

  return (
    <div className="mx-auto max-w-[1200px] space-y-6">
      <div className="flex items-start gap-3.5">
        <Motif />
        <div className="min-w-0 space-y-1">
          <h2 className="text-[26px] leading-tight font-extrabold text-heading [overflow-wrap:anywhere]">
            {greeting(beirutHour())}
            {firstName ? `, ${firstName}` : ''}
          </h2>
          <p className="text-muted">Here's your day at a glance.</p>
          <p className="text-sm text-muted">{data.cohortName ?? 'No cohort assigned yet'}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <HomeCard title="Today's attendance">
          {data.today ? (
            <div className="flex flex-wrap gap-2">
              <StatusPill status={data.today.status} />
              <StatusPill status={data.today.mode} />
            </div>
          ) : (
            <>
              <StatusPill tone="grey">Not taken yet</StatusPill>
              <p className="text-sm text-muted">No attendance has been recorded for you today.</p>
            </>
          )}
        </HomeCard>

        <HomeCard title="My attendance rate">
          <AttendanceRate rate={data.rate} minRate={data.minRate} />
        </HomeCard>

        <HomeCard title="Pending absence requests">
          <p className="text-3xl font-bold text-heading">{data.pendingAbsenceRequests}</p>
          <p className="text-sm text-muted">
            {data.pendingAbsenceRequests === 0
              ? 'No pending absence requests.'
              : 'Waiting for staff to review your requests.'}
          </p>
          <Link
            to="/my-attendance"
            className="inline-block font-semibold text-brand hover:underline"
          >
            My attendance
          </Link>
        </HomeCard>

        <HomeCard title="Placement status">
          <PlacementStatus placement={data.placement} />
        </HomeCard>

        <StipendCard key={user?.userId} />
      </div>
    </div>
  )
}

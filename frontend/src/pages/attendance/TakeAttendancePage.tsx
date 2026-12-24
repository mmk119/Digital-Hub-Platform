// Attendance page: load today's register for a cohort assigned to the signed-in trainer.
import { useState, type ReactNode } from 'react'
import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { EmptyState, ErrorState, LoadingRows } from '../../components'
import { useApi } from '../../hooks/useApi'
import type { Cohort, Day } from './attendance'
import { AttendanceForm } from './AttendanceForm'

export default function TakeAttendancePage() {
  const { user } = useAuth()
  const result = useApi(
    (signal) => api.get<{ data: Cohort[] }>('/me/attendance-cohorts', { signal }),
    [user?.userId],
  )
  if (result.loading)
    return (
      <StateBox>
        <LoadingRows label="Loading your cohorts" />
      </StateBox>
    )
  if (result.error)
    return (
      <StateBox>
        <ErrorState message={result.error} onRetry={result.reload} />
      </StateBox>
    )
  const cohorts = result.data?.data
  if (!cohorts?.length)
    return (
      <StateBox>
        <EmptyState
          title="No cohorts yet"
          message="You're not on the staff of any cohort. Ask the director to add you."
        />
      </StateBox>
    )
  return <Attendance key={user?.userId} cohorts={cohorts} />
}

// The same card around the loading, error and empty states as the other pages
function StateBox({ children }: { children: ReactNode }) {
  return <div className="overflow-hidden rounded-card border border-line bg-paper">{children}</div>
}

function Attendance({ cohorts }: { cohorts: Cohort[] }) {
  const [id, setId] = useState(cohorts[0].cohortId)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const cohort = cohorts.find((c) => c.cohortId === id) ?? cohorts[0]
  const { cohortId, today } = cohort
  const result = useApi(
    (signal) => api.get<{ data: Day }>(`/cohorts/${cohortId}/attendance-days/${today}`, { signal }),
    [cohortId, today],
  )
  const day = result.data?.data
  const date = new Date(today + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
  function discard() {
    if (dirty && !window.confirm('Discard unsaved attendance changes?')) return false
    setDirty(false)
    return true
  }
  return (
    <section className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-accent-ink">Today</p>
          <h2 className="text-xl font-bold text-heading">{date}</h2>
        </div>
        <label className="flex items-center gap-3 font-semibold">
          Cohort
          <select
            className="input"
            value={id}
            disabled={saving}
            onChange={(e) => {
              if (discard()) setId(Number(e.target.value))
            }}
          >
            {cohorts.map((c) => (
              <option key={c.cohortId} value={c.cohortId}>
                Cohort {c.cohortNumber}
              </option>
            ))}
          </select>
        </label>
      </div>
      {result.loading ? (
        <StateBox>
          <LoadingRows columns={4} label="Loading attendance" />
        </StateBox>
      ) : result.error ? (
        <StateBox>
          <ErrorState message={result.error} onRetry={result.reload} />
        </StateBox>
      ) : day?.holiday ? (
        // SCRUM-99: no class on a holiday, so there is no sheet to fill in
        <p
          role="status"
          className="rounded-card border border-line bg-brand-tint px-5 py-4 text-[17px] font-semibold text-brand-dark"
        >
          Today is a holiday: {day.holiday.name}. There's no attendance to take.
        </p>
      ) : day?.records.length ? (
        <AttendanceForm
          key={cohortId}
          initial={day}
          saving={saving}
          setSaving={setSaving}
          setDirty={setDirty}
          reload={() => {
            if (discard()) result.reload()
          }}
        />
      ) : (
        <StateBox>
          <EmptyState
            title="No trainees today"
            message="Nobody is enrolled in this cohort today. Pick another cohort above."
          />
        </StateBox>
      )}
    </section>
  )
}

// Attendance page: load today's register for a cohort assigned to the signed-in trainer.
import { useState } from 'react'
import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { useApi } from '../../hooks/useApi'
import type { Cohort, Day } from './attendance'
import { AttendanceForm } from './AttendanceForm'

export default function TakeAttendancePage() {
  const { user } = useAuth()
  const result = useApi(
    (signal) => api.get<{ data: Cohort[] }>('/me/attendance-cohorts', { signal }),
    [user?.userId],
  )
  if (result.loading) return <p role="status">Loading your cohorts…</p>
  if (result.error) return <Retry message={result.error} retry={result.reload} />
  const cohorts = result.data?.data
  if (!cohorts?.length) return <p>No cohorts are assigned to you.</p>
  return <Attendance key={user?.userId} cohorts={cohorts} />
}

function Retry({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-line bg-paper p-6">
      {message}{' '}
      <button className="ml-2 text-brand underline" onClick={retry}>
        Try again
      </button>
    </div>
  )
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
        <p role="status">Loading attendance…</p>
      ) : result.error ? (
        <Retry message={result.error} retry={result.reload} />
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
        <div className="rounded-2xl border border-line bg-paper p-8 text-center">
          No trainees are enrolled in this cohort today.
        </div>
      )}
    </section>
  )
}

// Attendance register: filters use the staff member's visible cohorts and the Beirut calendar.
import { useState } from 'react'
import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { ErrorState } from '../../components/ErrorState'
import { ExportButton } from '../../components/ExportButton'
import { LoadingRows } from '../../components/LoadingRows'
import { useApi } from '../../hooks/useApi'
import { cohortName, type Cohort } from '../cohorts/cohortTypes'
import { RegisterGrid, type Register } from './RegisterGrid'

type Choice = Pick<Cohort, 'cohortId' | 'cohortNumber' | 'status'>

function currentMonth() {
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Beirut' }).format(new Date())
  return date.slice(0, 7)
}

export default function RegisterPage() {
  const { user } = useAuth()
  const result = useApi(
    (signal) => api.get<{ data: Choice[] }>('/cohorts', { signal }),
    [user?.userId],
  )
  if (result.loading) return <LoadingRows label="Loading cohorts" />
  if (result.error) return <ErrorState message={result.error} onRetry={result.reload} />
  const cohorts = result.data?.data
  if (!cohorts?.length) return <p>No cohorts available.</p>
  return <MonthlyRegister key={user?.userId} cohorts={cohorts} />
}

function MonthlyRegister({ cohorts }: { cohorts: Choice[] }) {
  const [id, setId] = useState(
    () => (cohorts.find((c) => c.status === 'InTraining') ?? cohorts[0]).cohortId,
  )
  const [month, setMonth] = useState(currentMonth)
  const valid = /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month)
  return (
    <section className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-end gap-4">
        <label className="grid gap-1.5 text-sm font-semibold">
          Cohort
          <select
            className="input min-w-48"
            value={id}
            onChange={(event) => setId(Number(event.target.value))}
          >
            {cohorts.map((c) => (
              <option key={c.cohortId} value={c.cohortId}>
                {cohortName(c)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
          Month
          <input
            className="input"
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            required
          />
        </label>
        <ExportButton
          path={`/cohorts/${id}/register/export`}
          query={{ month }}
          fileName={`attendance-${month}.xlsx`}
          disabled={!valid}
        />
      </div>
      {valid ? <Results id={id} month={month} /> : <p role="status">Choose a month.</p>}
    </section>
  )
}

function Results({ id, month }: { id: number; month: string }) {
  const result = useApi(
    (signal) =>
      api.get<{ data: Register }>(`/cohorts/${id}/register`, { query: { month }, signal }),
    [id, month],
  )
  if (result.loading) return <LoadingRows columns={7} label="Loading register" />
  if (result.error) return <ErrorState message={result.error} onRetry={result.reload} />
  const register = result.data?.data
  if (!register?.days.length)
    return (
      <div
        role="status"
        className="rounded-card border border-line bg-paper px-6 py-14 text-center"
      >
        <h2 className="font-bold text-heading">No attendance recorded this month.</h2>
        <p className="mt-2 text-muted">Choose another month or cohort.</p>
      </div>
    )
  return <RegisterGrid register={register} />
}

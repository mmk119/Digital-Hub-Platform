import { useState } from 'react'
import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { ErrorState, LoadingRows } from '../../components'
import { useApi } from '../../hooks/useApi'
import { beirutToday, plural } from '../overview/overviewTypes'
import type { Stipend } from './types'

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const monthFormat = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

function monthLabel(month: string) {
  return monthFormat.format(new Date(`${month}-01T00:00:00Z`))
}

// The API calculates every amount. The card only sums the already rounded late amounts for display.
// showMonth: only when the title doesn't already name the month ("Stipend this month")
function StipendDetails({ data, showMonth }: { data: Stipend; showMonth: boolean }) {
  const lateCents = data.days.reduce(
    (sum, day) => sum + (day.status === 'Late' ? Math.round(day.amount * 100) : 0),
    0,
  )
  return (
    <>
      <p className="text-3xl font-bold text-heading">{money.format(data.total)}</p>
      {showMonth && <p className="text-sm text-muted">{monthLabel(data.month)}</p>}
      {data.days.length === 0 ? (
        <p className="text-sm text-muted">No attendance recorded for this month.</p>
      ) : (
        <div className="space-y-2 text-sm text-muted">
          <p>
            {plural(data.fullDays, 'full day')}, {plural(data.lateDays, 'late day')}
            {data.lateDays > 0 && ` (${money.format(lateCents / 100)})`}
          </p>
          <p>
            {plural(data.absentDays, 'absent day')}, {plural(data.excusedDays, 'excused day')}
          </p>
        </div>
      )}
      {data.partial && (
        <p className="rounded-control bg-paper-2 px-3 py-2 text-sm text-ink">
          Only the days in your cohorts. This trainee also has days in another cohort this month,
          and those aren't counted here.
        </p>
      )}
      <p className="text-sm text-muted">
        Earned from recorded attendance. This is not a payment record.
      </p>
    </>
  )
}

// With no traineeId, the API uses the authenticated trainee; staff choose a profile and month.
export function StipendCard({ traineeId }: { traineeId?: number }) {
  const { user } = useAuth()
  const staffView = traineeId !== undefined
  const currentMonth = beirutToday().slice(0, 7)
  const [month, setMonth] = useState(currentMonth)
  const result = useApi(
    (signal) =>
      api.get<{ data: Stipend }>(staffView ? `/trainees/${traineeId}/stipend` : '/me/stipend', {
        signal,
        query: staffView ? { month } : undefined,
      }),
    [user?.userId, traineeId, staffView ? month : null],
  )
  const data = !result.loading && !result.error ? result.data?.data : undefined
  const title = staffView
    ? month === currentMonth
      ? 'Stipend this month'
      : `Stipend for ${monthLabel(month)}`
    : data
      ? `Earned in ${monthLabel(data.month)}`
      : 'Monthly stipend'

  return (
    <section
      aria-label="Monthly stipend"
      className="min-w-0 space-y-4 rounded-card border border-line bg-paper p-5 sm:p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-xl font-bold text-heading">{title}</h3>
        {staffView && (
          <label className="flex w-full flex-col gap-1 text-sm font-medium text-muted sm:w-auto">
            Stipend month
            <input
              type="month"
              className="input min-w-0 w-full"
              value={month}
              min="0001-01"
              max={currentMonth}
              onChange={(event) => {
                const next = event.target.value
                if (/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(next)) setMonth(next)
              }}
            />
          </label>
        )}
      </header>
      {result.loading ? (
        <LoadingRows rows={2} columns={2} label="Loading stipend" />
      ) : result.error || !data ? (
        <ErrorState
          title="We couldn't load the stipend"
          message={result.error ?? undefined}
          onRetry={result.reload}
        />
      ) : (
        <StipendDetails data={data} showMonth={staffView && month === currentMonth} />
      )}
    </section>
  )
}

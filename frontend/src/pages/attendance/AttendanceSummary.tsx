import { Button } from '../../components/Button'
import type { MyAttendance } from './myAttendanceTypes'

interface Props {
  month: string
  attendance: MyAttendance
  onMonthChange: (month: string) => void
}

export default function AttendanceSummary({ month, attendance, onMonthChange }: Props) {
  const { days, rate, minRate } = attendance

  const presentCount = days.filter((day) => day.status === 'Present').length

  const lateCount = days.filter((day) => day.status === 'Late').length

  const monthLabel = new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

  const currentMonth = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Beirut',
  })
    .format(new Date())
    .slice(0, 7)

  const belowMinimum = rate !== null && rate < minRate

  function changeMonth(direction: number) {
    const date = new Date(`${month}-01T00:00:00Z`)

    date.setUTCMonth(date.getUTCMonth() + direction)

    onMonthChange(date.toISOString().slice(0, 7))
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-heading">{monthLabel}</h2>

          {rate === null && days.length > 0 && <p className="text-muted">No rate yet</p>}
          {rate !== null && (
            <p className="text-muted">
              {rate}% so far. Present {presentCount} {presentCount === 1 ? 'day' : 'days'}, late{' '}
              {lateCount} {lateCount === 1 ? 'day' : 'days'}.
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            onClick={() => changeMonth(-1)}
            disabled={month === '0001-01'}
          >
            Previous month
          </Button>

          {month < currentMonth && (
            <Button variant="secondary" onClick={() => changeMonth(1)}>
              Next month
            </Button>
          )}
        </div>
      </div>

      {days.some((day) => day.status === null) && (
        <p className="text-sm text-muted">
          Days shown as “Not marked” count as absent in your attendance rate.
        </p>
      )}

      {/* Monthly attendance against the configured minimum. */}
      {rate !== null && (
        <div className="max-w-md space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className={`font-semibold ${belowMinimum ? 'text-danger' : 'text-ok'}`}>
              Attendance: {rate}%
            </span>

            <span className="text-muted">Minimum: {minRate}%</span>
          </div>

          <div
            role="progressbar"
            aria-label="Monthly attendance rate"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={rate}
            className="relative h-3 rounded-full bg-paper-2"
          >
            <div
              className={`h-full rounded-full ${belowMinimum ? 'bg-danger' : 'bg-ok'}`}
              style={{ width: `${rate}%` }}
            />

            <div
              aria-hidden="true"
              className="absolute -top-1 h-5 w-0.5 bg-heading"
              style={{ left: `${minRate}%` }}
            />
          </div>

          {belowMinimum && (
            <p className="text-sm text-danger">Your attendance is below the {minRate}% minimum.</p>
          )}
        </div>
      )}
    </section>
  )
}

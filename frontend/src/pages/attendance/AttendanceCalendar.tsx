import { StatusPill } from '../../components/StatusPill'
import { EmptyState } from '../../components/EmptyState'
import type { AttendanceDay } from './myAttendanceTypes'

interface Props {
  month: string
  days: AttendanceDay[]
}

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function AttendanceCalendar({ month, days }: Props) {
  const [year, monthNumber] = month.split('-').map(Number)

  const firstDay = new Date(`${month}-01T00:00:00Z`)

  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()

  const offset = (firstDay.getUTCDay() + 6) % 7

  const records = new Map(days.map((day) => [day.date, day]))

  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Beirut',
  }).format(new Date())

  const monthLabel = firstDay.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

  if (days.length === 0) {
    return (
      <div className="rounded-card border border-line bg-paper">
        <EmptyState
          title="No attendance recorded this month."
          message="Choose another month to view your attendance."
        />
      </div>
    )
  }

  return (
    <section aria-label={`Attendance for ${monthLabel}`} className="@container min-w-0">
      {/* Monthly calendar */}
      <div className="hidden rounded-card border border-line bg-paper p-4 @min-[850px]:block">
        <div className="mb-3 grid grid-cols-7 gap-2">
          {weekdays.map((day) => (
            <div key={day} className="px-2 py-2 text-sm font-semibold text-muted">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: offset }, (_, index) => (
            <div key={`empty-${index}`} aria-hidden="true" />
          ))}

          {Array.from({ length: daysInMonth }, (_, index) => {
            const dayNumber = index + 1

            const date = `${month}-${String(dayNumber).padStart(2, '0')}`

            const record = records.get(date)

            const isToday = date === today
            const isUpcoming = date > today

            const weekday = (offset + index) % 7
            const isWeekend = weekday === 5 || weekday === 6

            return (
              <div
                key={date}
                className={`min-h-28 min-w-0 space-y-2 rounded-md border p-2 ${
                  isToday
                    ? 'border-brand bg-paper ring-1 ring-brand'
                    : isWeekend
                      ? 'border-line bg-paper-2'
                      : 'border-line bg-paper'
                }`}
              >
                <div className="flex flex-wrap items-center gap-1">
                  <time
                    dateTime={date}
                    aria-current={isToday ? 'date' : undefined}
                    className="font-semibold text-heading"
                  >
                    {dayNumber}
                  </time>

                  {isToday && <span className="text-sm font-semibold text-brand">Today</span>}
                </div>

                {record ? (
                  <>
                    {record.status ? (
                      <StatusPill status={record.status} />
                    ) : (
                      <p className="text-sm text-muted">Not marked</p>
                    )}

                    <p className="text-sm text-muted">{record.mode}</p>

                    {record.status === 'Late' && record.arrivalTime && (
                      <p className="text-xs font-medium text-warn">{record.arrivalTime}</p>
                    )}
                  </>
                ) : (
                  isUpcoming && !isWeekend && <p className="text-sm text-muted">Upcoming</p>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Phone layout */}
      <ul aria-label="Daily attendance" className="space-y-3 @min-[850px]:hidden">
        {days.map((day) => (
          <li
            key={day.date}
            className={`rounded-card border bg-paper p-4 ${
              day.date === today ? 'border-brand ring-1 ring-brand' : 'border-line'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <time dateTime={day.date} className="font-semibold text-heading">
                {new Date(day.date + 'T00:00:00Z').toLocaleDateString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  timeZone: 'UTC',
                })}

                {day.date === today && <span className="ml-2 text-sm text-brand">Today</span>}
              </time>

              {day.status ? (
                <StatusPill status={day.status} />
              ) : (
                <span className="text-sm text-muted">Not marked</span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap justify-between gap-2 text-sm text-muted">
              <span>{day.mode}</span>

              {day.status === 'Late' && day.arrivalTime && (
                <span className="text-warn">Arrival: {day.arrivalTime}</span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

// Attendance register grid: dates and rates come from the same monthly query.
import { marks, type Mark, type Day } from './attendance'
import { markTitle } from './attendanceRules'

export type Register = {
  days: Pick<Day, 'date' | 'mode'>[]
  minRate: number
  trainees: {
    traineeId: number
    fullName: string
    marks: Partial<Record<string, Mark>>
    // The arrival time of each Late day, ex: { "2026-12-10": "10:30" }
    arrivals?: Partial<Record<string, string>>
    rate: number | null
  }[]
}

const colors: Record<Mark, string> = {
  Present: 'bg-ok-tint text-ok',
  Late: 'bg-warn-tint text-warn',
  Absent: 'bg-danger-tint text-danger',
  Excused: 'bg-brand-tint text-brand-dark',
}

function Badge({ mark, arrivalTime }: { mark: Mark; arrivalTime?: string | null }) {
  const title = markTitle(mark, arrivalTime)
  return (
    <span
      title={title}
      className={`inline-grid size-7 place-items-center rounded-lg text-xs font-bold ${colors[mark]}`}
    >
      <span aria-hidden="true">{mark[0]}</span>
      <span className="sr-only">{title}</span>
    </span>
  )
}

const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' })

export function RegisterGrid({ register }: { register: Register }) {
  const { days, trainees, minRate } = register
  const below = trainees.filter((row) => row.rate !== null && row.rate < minRate).length
  return (
    <div className="overflow-hidden rounded-card border border-line bg-paper">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <h2 className="font-bold text-heading">
          {trainees.length} {trainees.length === 1 ? 'trainee' : 'trainees'} · {days.length}{' '}
          {days.length === 1 ? 'day' : 'days'} recorded
        </h2>
        <span
          className={`rounded-full px-3 py-1 text-sm font-semibold ${below ? 'bg-danger-tint text-danger' : 'bg-quiet-tint text-muted'}`}
        >
          {below} below {minRate}%
        </span>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 px-5 pb-5 text-sm text-muted">
        {marks.map((mark) => (
          <span className="flex items-center gap-2" key={mark}>
            <span aria-hidden="true">
              <Badge mark={mark} />
            </span>
            {mark}
          </span>
        ))}
        <span className="flex items-center gap-2">
          <span className="size-5 rounded border border-accent bg-accent-tint" />
          Remote day
        </span>
        <span className="self-center">— No mark</span>
      </div>
      <div className="overflow-x-auto" role="region" aria-label="Scrollable attendance register">
        <table className="w-full border-separate border-spacing-0 text-center text-sm">
          <caption className="sr-only">
            Attendance by trainee and day. Rates below {minRate}% are highlighted.
          </caption>
          <thead className="text-muted">
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-10 border-y border-line bg-page px-3 py-3 text-left sm:px-5"
              >
                Trainee
              </th>
              {days.map(({ date, mode }) => (
                <th
                  scope="col"
                  key={date}
                  title={date + ' · ' + mode}
                  className={`min-w-12 border-y border-line px-2 py-2 ${mode === 'Remote' ? 'bg-accent-tint text-accent-ink' : 'bg-page'}`}
                >
                  <span className="sr-only">
                    {date} {mode}
                  </span>
                  <span aria-hidden="true">
                    <span className="block text-xs font-medium">
                      {weekday.format(new Date(date))}
                    </span>
                    {date.slice(-2)}
                  </span>
                </th>
              ))}
              <th scope="col" className="sticky right-0 border-y border-line bg-page px-3">
                Rate
              </th>
            </tr>
          </thead>
          <tbody>
            {trainees.map((row) => (
              <tr key={row.traineeId} className="group">
                <th
                  scope="row"
                  className="sticky left-0 border-b border-line bg-paper px-3 py-3 text-left font-semibold group-hover:bg-page sm:px-5"
                >
                  <span className="block w-28 break-words sm:w-48">{row.fullName}</span>
                </th>
                {days.map(({ date, mode }) => {
                  const mark = row.marks[date]
                  return (
                    <td
                      key={date}
                      className={`border-b border-line p-2 ${mode === 'Remote' ? 'bg-accent-tint/50' : ''}`}
                    >
                      {mark ? (
                        <Badge mark={mark} arrivalTime={row.arrivals?.[date]} />
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  )
                })}
                <td className="sticky right-0 border-b border-line bg-paper px-2 font-bold group-hover:bg-page">
                  {row.rate === null ? (
                    <span className="whitespace-nowrap font-medium text-muted">No days</span>
                  ) : row.rate < minRate ? (
                    <span className="inline-block rounded-lg bg-danger-tint px-2 py-1 text-danger">
                      <span className="sr-only">Below minimum </span>
                      {row.rate}%
                    </span>
                  ) : (
                    <span>{row.rate}%</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="px-5 py-4 text-sm text-muted">
        Rate = (Present + Late) ÷ days recorded, excused days left out
      </p>
    </div>
  )
}

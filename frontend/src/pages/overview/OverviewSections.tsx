// The parts of the Overview page (design screen 2). Each one gets the numbers the API counted
// and only turns them into words; nothing is counted here.

import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { initials } from '../../auth/roles'
import { EmptyState, StatusPill, Table, type Column } from '../../components'
import { cohortDates, cohortName, formatDate } from '../cohorts/cohortTypes'
import {
  beirutToday,
  cohortNumbers,
  dayNames,
  joinNames,
  plural,
  rate,
  type Overview,
  type WeekDay,
} from './overviewTypes'

// A link that looks like the secondary button, for "View all cohorts"
const secondaryLink =
  'inline-flex min-h-11 items-center justify-center rounded-control border border-line-strong bg-paper px-5 text-[15px] font-semibold whitespace-nowrap text-ink hover:bg-paper-2'
// A small link at the end of a list item, ex: "Review absence requests"
const smallLink =
  'self-start text-sm font-semibold text-brand underline-offset-4 hover:text-brand-dark hover:underline'

export function Card({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section
      aria-label={title}
      className="flex min-w-0 flex-col gap-4 rounded-card border border-line bg-paper p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-heading">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

// The three cyan squares from the logo, next to the greeting
export function Motif() {
  return (
    <span aria-hidden="true" className="mt-2.5 inline-grid shrink-0 grid-cols-[7px_7px] gap-[3px]">
      <i className="block size-[7px] rounded-[2px] bg-accent" />
      <i className="block size-[7px] rounded-[2px] bg-accent opacity-55" />
      <i className="col-start-2 block size-[7px] rounded-[2px] bg-accent" />
    </span>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-card border border-line bg-paper px-6 py-5">
      <span className="text-sm font-semibold text-muted">{label}</span>
      <span className="text-[32px] leading-tight font-bold text-ink">{value}</span>
      <span className="text-sm text-muted">{note}</span>
    </div>
  )
}

// Four cards for the director; the admin gets the first two
export function StatCards({ data }: { data: Overview }) {
  const { traineesInTraining, today, openHiringRequests, placedThisYear } = data
  const notTaken = today?.notTakenCohorts.length
    ? `, ${cohortNumbers(today.notTakenCohorts)} not taken yet`
    : ''

  return (
    <div
      className={`grid gap-4 sm:grid-cols-2 ${openHiringRequests ? 'xl:grid-cols-4' : ''}`}
      role="group"
      aria-label="Today at a glance"
    >
      <Stat
        label="Trainees in training"
        value={String(traineesInTraining.total)}
        note={
          cohortNumbers(traineesInTraining.cohorts.map((cohort) => cohort.cohortNumber)) ||
          'No cohort in training now'
        }
      />
      <Stat
        label="Today's attendance"
        value={today ? `${today.presentOrLate} of ${today.total}` : 'Not taken yet'}
        note={
          today
            ? `${today.absent} absent, ${today.excused} excused${notTaken}`
            : traineesInTraining.cohorts.length
              ? 'Trainers take it in the morning'
              : 'No cohort in training now'
        }
      />
      {openHiringRequests && (
        <Stat
          label="Open hiring requests"
          value={String(openHiringRequests.total)}
          note={
            openHiringRequests.waitingForMatching
              ? `${openHiringRequests.waitingForMatching} waiting for matching`
              : 'None waiting for matching'
          }
        />
      )}
      {placedThisYear && (
        <Stat
          label="Placed this year"
          value={String(placedThisYear.total)}
          note={`${placedThisYear.kept} kept, ${placedThisYear.inInternship} in internship`}
        />
      )}
    </div>
  )
}

type CohortRow = Overview['cohorts'][number]

const cohortColumns: Column<CohortRow>[] = [
  {
    key: 'cohortNumber',
    header: 'Cohort',
    hideLabelOnCard: true,
    render: (cohort) => (
      <Link
        to={`/cohorts/${cohort.cohortId}`}
        className="font-semibold text-brand underline-offset-4 hover:underline"
      >
        {cohortName(cohort)}
      </Link>
    ),
  },
  { key: 'status', header: 'Status', render: (cohort) => <StatusPill status={cohort.status} /> },
  { key: 'dates', header: 'Dates', render: cohortDates },
  {
    key: 'traineeCount',
    header: 'Trainees',
    align: 'right',
    render: (cohort) =>
      cohort.traineeCount ? (
        cohort.traineeCount
      ) : (
        <span className="text-muted">No trainees yet</span>
      ),
  },
]

export function CohortsCard({ data }: { data: Overview }) {
  return (
    <Card
      title="Cohorts"
      action={
        <Link to="/cohorts" className={secondaryLink}>
          View all cohorts
        </Link>
      }
    >
      <Table
        caption="Cohorts"
        columns={cohortColumns}
        rows={data.cohorts}
        rowKey={(cohort) => cohort.cohortId}
        empty={{ title: 'No cohorts yet', message: 'Cohorts show up here once they are created.' }}
      />
    </Card>
  )
}

// The tallest bar, for a day when everyone came
const BAR_HEIGHT = 160

function DayBar({ day, today }: { day: WeekDay; today: string }) {
  const { weekday, monthDay } = dayNames(day.date)
  const taken = day.presentOrLate !== null && day.total !== null
  const height =
    taken && day.total ? Math.round((BAR_HEIGHT * (day.presentOrLate ?? 0)) / day.total) : 0

  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
      {taken ? (
        <span className="text-[15px] font-bold whitespace-nowrap">
          {day.presentOrLate} of {day.total}
        </span>
      ) : (
        <span className="text-sm whitespace-nowrap text-muted">
          {day.date < today ? 'Not taken' : 'Not yet'}
        </span>
      )}
      <div className="flex w-full max-w-14 items-end" style={{ height: BAR_HEIGHT }}>
        {taken ? (
          <div className="w-full rounded-t bg-brand" style={{ height: Math.max(height, 2) }} />
        ) : (
          <div className="h-full w-full rounded-t border-2 border-b-0 border-dashed border-line-strong" />
        )}
      </div>
      <span className="text-sm font-semibold">{weekday}</span>
      <span className="text-sm whitespace-nowrap text-muted">{monthDay}</span>
    </div>
  )
}

// What a screen reader hears for the bars, ex: "Monday 17 of 18, Tuesday 17 of 18, Wednesday not taken yet"
function weekSummary(days: WeekDay[]): string {
  const long = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' })
  return days
    .map((day) => {
      const name = long.format(new Date(`${day.date}T00:00:00Z`))
      return day.presentOrLate === null
        ? `${name} not taken yet`
        : `${name} ${day.presentOrLate} of ${day.total}`
    })
    .join(', ')
}

export function WeekCard({ data }: { data: Overview }) {
  const today = beirutToday()

  return (
    <Card title="Attendance this week">
      {data.week.length === 0 ? (
        <EmptyState
          title="No cohort in training right now"
          message="The week shows up here once a cohort starts training."
        />
      ) : (
        data.week.map((cohort) => (
          <div key={cohort.cohortId} className="flex flex-col gap-3">
            <p className="text-sm text-muted">
              {cohortName(cohort)}, present or late out of {plural(cohort.traineeCount, 'trainee')}
            </p>
            <div
              role="img"
              aria-label={`${cohortName(cohort)} attendance this week: ${weekSummary(cohort.days)}.`}
              className="flex items-end gap-2 border-b border-line-strong pt-2 sm:gap-4"
            >
              {cohort.days.map((day) => (
                <DayBar key={day.date} day={day} today={today} />
              ))}
            </div>
          </div>
        ))
      )}
    </Card>
  )
}

function Attention({
  pill,
  title,
  text,
  link,
}: {
  pill: ReactNode
  title: string
  text: string
  link: ReactNode
}) {
  return (
    <li className="flex flex-col gap-1.5 border-b border-line py-3.5 first:pt-0 last:border-b-0 last:pb-0">
      <span className="flex flex-wrap items-center gap-2">
        {pill}
        <span className="font-bold">{title}</span>
      </span>
      <span className="text-sm text-muted">{text}</span>
      {link}
    </li>
  )
}

// "Bilal" for Bilal Odeh
const firstName = (fullName: string) => fullName.trim().split(/\s+/)[0] ?? fullName

export function NeedsAttention({ data }: { data: Overview }) {
  const { minRate, lowAttendance, absenceRequests, waitingForMatching } = data.needsAttention
  const extraLow = lowAttendance.total - lowAttendance.items.length
  const extraRequests = (waitingForMatching?.total ?? 0) - (waitingForMatching?.items.length ?? 0)
  const nothing =
    lowAttendance.total === 0 && absenceRequests.total === 0 && !waitingForMatching?.total

  return (
    <Card title="Needs attention">
      {nothing ? (
        <EmptyState
          title="Nothing needs attention"
          message="Attendance, absence requests and matching are all up to date."
        />
      ) : (
        <ul className="flex flex-col">
          {lowAttendance.items.map((trainee) => (
            <Attention
              key={trainee.traineeId}
              pill={<StatusPill tone="red">{rate(trainee.rate)}</StatusPill>}
              title={trainee.fullName}
              text={`Attendance is below the ${rate(minRate)} minimum.`}
              link={
                <Link to={`/trainees/${trainee.traineeId}`} className={smallLink}>
                  View {firstName(trainee.fullName)}'s attendance
                </Link>
              }
            />
          ))}
          {extraLow > 0 && (
            <Attention
              pill={<StatusPill tone="red">{`${extraLow} more`}</StatusPill>}
              title="Other trainees under the minimum"
              text={`${plural(extraLow, 'more trainee')} below ${rate(minRate)} attendance.`}
              link={
                <Link to="/register" className={smallLink}>
                  Open the attendance register
                </Link>
              }
            />
          )}
          {absenceRequests.total > 0 && (
            <Attention
              pill={<StatusPill tone="amber">{`${absenceRequests.total} waiting`}</StatusPill>}
              title="Absence requests"
              text={`${joinNames(
                absenceRequests.items.map((request) => request.fullName),
                absenceRequests.total,
              )} ${absenceRequests.total === 1 ? 'is' : 'are'} waiting for an answer.`}
              link={
                <Link to="/absence-requests" className={smallLink}>
                  Review absence requests
                </Link>
              }
            />
          )}
          {waitingForMatching?.items.map((request) => (
            <Attention
              key={request.hiringRequestId}
              pill={<StatusPill status={request.status} />}
              title={`${request.companyName} request`}
              text={`${request.roleTitle}, ${request.developersNeeded} needed. Waiting for matching.`}
              link={
                <Link to={`/matching/${request.hiringRequestId}`} className={smallLink}>
                  Open the matching list
                </Link>
              }
            />
          ))}
          {extraRequests > 0 && (
            <Attention
              pill={<StatusPill tone="amber">{`${extraRequests} more`}</StatusPill>}
              title="Other requests waiting"
              text={`${plural(extraRequests, 'more hiring request')} waiting for matching.`}
              link={
                <Link to="/matching" className={smallLink}>
                  Open AI matching
                </Link>
              }
            />
          )}
        </ul>
      )}
    </Card>
  )
}

export function RecentPlacements({
  placements,
}: {
  placements: NonNullable<Overview['recentPlacements']>
}) {
  return (
    <Card title="Recent placements">
      {placements.length === 0 ? (
        <EmptyState
          title="No placements yet"
          message="Trainees show up here once a company takes them."
        />
      ) : (
        <ul className="flex flex-col">
          {placements.map((placement) => (
            <li
              key={placement.placementId}
              className="flex items-center gap-3 border-b border-line py-3 first:pt-0 last:border-b-0"
            >
              <span
                aria-hidden="true"
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-tint text-[15px] font-bold text-accent-ink"
              >
                {initials(placement.fullName)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-bold">{placement.fullName}</span>
                <span className="text-sm text-muted">
                  {placement.companyName}, since {formatDate(placement.startDate)}
                </span>
              </span>
              <StatusPill status={placement.outcome} />
            </li>
          ))}
        </ul>
      )}
      <Link to="/placements" className={smallLink}>
        Open the placement board
      </Link>
    </Card>
  )
}

// One trainee in the ranked list: rank, name, fit score, why they are here, and where they stand.

import type { ReactNode } from 'react'
import { StatusPill } from '../../components'
import { ATTENDANCE_MINIMUM, initials, priorityLine, type Match } from './matchingTypes'

export function MatchCard({ match, rank }: { match: Match; rank: number }) {
  const removed = match.status === 'Removed'
  const lowAttendance = match.attendanceRate !== null && match.attendanceRate < ATTENDANCE_MINIMUM

  // The warning sits right after the rate it is about
  const details = [
    `Cohort ${match.cohortNumber ?? '?'}${match.trackName ? `, ${match.trackName}` : ''}`,
    match.attendanceRate === null
      ? 'No attendance yet'
      : `Attendance ${match.attendanceRate}%${lowAttendance ? `, under the ${ATTENDANCE_MINIMUM}% minimum` : ''}`,
    match.averageGrade === null ? 'No grades yet' : `Average grade ${match.averageGrade}%`,
  ]

  return (
    <li
      aria-label={`${rank}. ${match.fullName}`}
      className={`flex flex-col gap-2.5 rounded-2xl border border-line bg-paper p-4 ${removed ? 'opacity-70' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="w-5 font-bold text-muted">{rank}</span>
        <span
          aria-hidden="true"
          className="flex size-9 items-center justify-center rounded-full bg-accent-tint text-sm font-bold text-accent-ink"
        >
          {initials(match.fullName)}
        </span>
        <h4 className="min-w-0 flex-[1_1_140px] font-bold text-heading [overflow-wrap:anywhere]">
          {match.fullName}
        </h4>
        {match.aiScore === null ? (
          <span className="text-sm text-muted">No score</span>
        ) : (
          <span className="text-lg font-bold text-brand">
            {match.aiScore}
            <span className="sr-only"> out of 100 fit</span>
          </span>
        )}
      </div>

      <ul className="flex flex-col gap-1 pl-7.5 text-sm">
        <Reason>{priorityLine(match)}</Reason>
        {match.aiReason && <Reason>{match.aiReason}</Reason>}
        <Reason warn={lowAttendance}>{details.join('. ')}.</Reason>
      </ul>

      <div className="flex flex-wrap items-center gap-2.5 pl-7.5">
        <StatusPill status={match.source} />
        {match.status !== 'Suggested' && <StatusPill status={match.status} />}
      </div>
    </li>
  )
}

function Reason({ children, warn = false }: { children: ReactNode; warn?: boolean }) {
  return (
    <li className={`flex items-baseline gap-2 ${warn ? 'font-semibold text-danger' : ''}`}>
      <span
        aria-hidden="true"
        className={`size-1.5 flex-none -translate-y-0.5 rounded-full ${warn ? 'bg-danger' : 'bg-ok'}`}
      />
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </li>
  )
}

// SCRUM-103: the summary at the top of a trainee's profile, so staff see the whole picture first.
// LinkedIn and portfolio join the links with SCRUM-100, and the stipend with SCRUM-101.

import type { ReactNode } from 'react'
import { StatusPill } from '../../components'
import { percent } from '../cohorts/cohortTypes'
import { companyLine, type TraineeProfile } from './types'

// Only a real GitHub profile address becomes a link, never another site or a script
const GITHUB = /^https:\/\/github\.com\/[\w-]+\/?$/i

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-control bg-paper-2 px-4 py-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  )
}

export function TraineeSummary({ trainee }: { trainee: TraineeProfile }) {
  const { attendanceRate, absenceRate, belowMinimum, minRate, matchingStatus, company, githubUrl } =
    trainee
  const work = companyLine(matchingStatus, company)
  const github = githubUrl && GITHUB.test(githubUrl) ? githubUrl : null

  return (
    <section
      aria-labelledby="trainee-summary"
      className="flex flex-col gap-4 rounded-2xl border border-line bg-paper p-4 sm:p-6"
    >
      <h2 id="trainee-summary" className="font-bold text-heading">
        Summary
      </h2>
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Item label="Attendance">
          {attendanceRate === null ? (
            <span className="font-normal text-muted">No data yet</span>
          ) : (
            <span className={belowMinimum ? 'text-danger' : ''}>
              {percent(attendanceRate)}
              {belowMinimum && <span className="font-normal"> (under the {minRate}% minimum)</span>}
            </span>
          )}
        </Item>
        <Item label="Absence">
          {absenceRate === null ? (
            <span className="font-normal text-muted">No data yet</span>
          ) : (
            percent(absenceRate)
          )}
        </Item>
        <Item label="Matching">
          <StatusPill status={matchingStatus} />
        </Item>
        <Item label="Work">
          {work ?? <span className="font-normal text-muted">Not placed yet</span>}
        </Item>
      </dl>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-muted">Links</span>
        {github ? (
          <a
            href={github}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center rounded-control border border-line-strong bg-paper px-4 font-semibold text-brand hover:bg-paper-2 focus-visible:outline-2"
          >
            GitHub
          </a>
        ) : (
          <span className="text-sm">No links yet</span>
        )}
      </div>
    </section>
  )
}

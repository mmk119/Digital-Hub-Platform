// SCRUM-103: the summary at the top of a trainee's profile, so staff see the whole picture first.
// SCRUM-100 adds LinkedIn and portfolio to the links. The stipend comes with SCRUM-101.

import type { ReactNode } from 'react'
import { StatusPill } from '../../components'
import { percent } from '../cohorts/cohortTypes'
import { GITHUB_URL, isHttpsUrl, LINKEDIN_URL } from '../profile/profileRules'
import { companyLine, type TraineeProfile } from './types'

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-control bg-paper-2 px-4 py-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  )
}

export function TraineeSummary({ trainee }: { trainee: TraineeProfile }) {
  const { attendanceRate, absenceRate, belowMinimum, minRate, matchingStatus, company } = trainee
  const work = companyLine(matchingStatus, company)
  // Only a checked address becomes a link, never another site in disguise or a script
  const links = [
    { label: 'GitHub', url: trainee.githubUrl, valid: (url: string) => GITHUB_URL.test(url) },
    { label: 'LinkedIn', url: trainee.linkedinUrl, valid: (url: string) => LINKEDIN_URL.test(url) },
    { label: 'Portfolio', url: trainee.portfolioUrl, valid: isHttpsUrl },
  ].flatMap(({ label, url, valid }) => (url && valid(url) ? [{ label, url }] : []))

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
        {links.map(({ label, url }) => (
          <a
            key={label}
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center rounded-control border border-line-strong bg-paper px-4 font-semibold text-brand hover:bg-paper-2 focus-visible:outline-2"
          >
            {label}
          </a>
        ))}
        {!links.length && <span className="text-sm">No links yet</span>}
      </div>
    </section>
  )
}

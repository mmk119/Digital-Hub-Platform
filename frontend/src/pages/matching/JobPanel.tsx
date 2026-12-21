// The job description next to the ranked list (the page title already names the company and
// role): the key facts first, the skills the JD asks for
// that our trainees have, then the JD itself with those skills marked. A long JD is folded.

import { Fragment, useId, useState, type ReactNode } from 'react'
import { StatusPill } from '../../components'
import {
  deadlineNote,
  formatDate,
  jdSkillCounts,
  type Match,
  type MatchingRequest,
} from './matchingTypes'

// About 8 lines of the panel; a longer JD shows this much until it is opened
const FOLDED_LENGTH = 420

export function JobPanel({ request, matches }: { request: MatchingRequest; matches: Match[] }) {
  const textId = useId()
  const [unfolded, setUnfolded] = useState(false)
  const skills = jdSkillCounts(matches)
  const jd = request.jdText?.trim() ?? ''
  const long = jd.length > FOLDED_LENGTH
  const shown = long && !unfolded ? `${jd.slice(0, FOLDED_LENGTH).trimEnd()}…` : jd

  return (
    <aside
      aria-label="Job description"
      className="flex min-w-0 flex-[1_1_280px] flex-col gap-5 rounded-2xl border border-line bg-paper p-5 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:max-w-[360px] lg:overflow-y-auto"
    >
      <dl className="grid grid-cols-2 gap-3">
        <Fact label="Needed">
          {request.developersNeeded} {request.developersNeeded === 1 ? 'trainee' : 'trainees'}
        </Fact>
        <Fact label="Status">
          <StatusPill status={request.status} />
        </Fact>
        {request.companyField && <Fact label="Field">{request.companyField}</Fact>}
        <Fact label="Deadline" wide={!request.companyField}>
          {request.deadline ? (
            <>
              {formatDate(request.deadline)}{' '}
              <span className="font-normal text-muted">({deadlineNote(request.deadline)})</span>
            </>
          ) : (
            'No deadline'
          )}
        </Fact>
      </dl>

      {skills.length > 0 && (
        <section aria-labelledby={`${textId}-skills`} className="flex flex-col gap-2">
          <h4 id={`${textId}-skills`} className="text-sm font-bold text-heading">
            JD skills our trainees have
          </h4>
          <ul className="flex flex-wrap gap-1.5">
            {skills.map(({ skill, count }) => (
              <li
                key={skill}
                className="rounded-full bg-brand-tint px-2.5 py-1 text-[13px] font-semibold text-brand-dark"
              >
                {skill}{' '}
                <span className="font-normal">
                  · {count}
                  <span className="sr-only">
                    {' '}
                    {count === 1 ? 'trainee' : 'trainees'} on the list
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section
        aria-labelledby={`${textId}-jd`}
        className="flex flex-col gap-2 border-t border-line pt-4"
      >
        <h4 id={`${textId}-jd`} className="text-sm font-bold text-heading">
          Job description
        </h4>
        {jd ? (
          <p
            id={textId}
            className="text-[15px] leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]"
          >
            {markSkills(
              shown,
              skills.map((item) => item.skill),
            )}
          </p>
        ) : (
          <p className="text-sm text-muted">
            The text of this JD couldn't be read. Open the file to read it.
          </p>
        )}
        {long && (
          <button
            type="button"
            aria-expanded={unfolded}
            aria-controls={textId}
            onClick={() => setUnfolded((value) => !value)}
            className="min-h-11 cursor-pointer self-start font-semibold text-brand underline-offset-4 hover:underline"
          >
            {unfolded ? 'Show less' : 'Show the full JD'}
          </button>
        )}
        {request.jdUrl && (
          <a
            href={request.jdUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2"
          >
            Open the JD (PDF)
          </a>
        )}
      </section>
    </aside>
  )
}

function Fact({
  label,
  wide = false,
  children,
}: {
  label: string
  wide?: boolean
  children: ReactNode
}) {
  return (
    <div className={wide ? 'col-span-2' : ''}>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-0.5 font-semibold">{children}</dd>
    </div>
  )
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Marks each skill as a whole word, the same rule as the server: "Java" isn't marked in "JavaScript"
function markSkills(text: string, skills: string[]): ReactNode {
  if (skills.length === 0) return text
  const words = [...skills].sort((a, b) => b.length - a.length).map(escapeRegex)
  const pattern = new RegExp(`(?<![a-z0-9])(${words.join('|')})(?![a-z0-9])`, 'gi')
  const parts = text.split(pattern)
  return parts.map((part, index) =>
    // split() puts the matched words at the odd places
    index % 2 === 1 ? (
      <mark key={index} className="rounded bg-brand-tint px-0.5 font-semibold text-brand-dark">
        {part}
      </mark>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  )
}

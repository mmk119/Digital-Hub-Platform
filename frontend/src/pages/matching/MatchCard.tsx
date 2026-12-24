// One trainee in the ranked list. Read at a glance, from left to right: the rank, who it is,
// how well they fit (a ring with the score), then why: where they stand, the reason, the JD
// skills they have, and their attendance and grade. Under that, what the lead can do (SCRUM-35):
// read the CV, and take the trainee off the list or put them back.

import { useId, useState } from 'react'
import { Button, StatusPill, type Tone } from '../../components'
import { FileIcon } from '../../components/icons'
import {
  fitBand,
  initials,
  priorityLine,
  reasonText,
  scoredBy,
  skillsJdFirst,
  toggleButtonId,
  type Match,
} from './matchingTypes'

// The top skills for this role show first (the JD ones lead); "+3 more" opens the rest
const SHOWN_SKILLS = 5

export interface MatchCardActions {
  onViewCv: () => void
  // Missing when the trainee can't change any more (sent, or the list is closed)
  onToggle?: () => void
  // This card's change is being saved
  busy: boolean
  // Another change or a run is being saved, so this card waits
  waiting: boolean
}

export function MatchCard({
  match,
  rank,
  actions,
  highlighted = false,
  minRate,
}: {
  match: Match
  rank: number
  // The center's minimum, sent with the list
  minRate: number
  actions?: MatchCardActions
  // Just added or put back: a short ring shows where it went
  highlighted?: boolean
}) {
  const removed = match.status === 'Removed'
  const lowAttendance = match.attendanceRate !== null && match.attendanceRate < minRate
  const by = scoredBy(match)
  const reason = reasonText(match)

  const inJd = new Set(match.jdSkills.map((skill) => skill.toLowerCase()))
  const skills = skillsJdFirst(match.skills, match.jdSkills)
  const hidden = skills.length - SHOWN_SKILLS
  const [allSkills, setAllSkills] = useState(false)
  const skillsId = useId()

  return (
    <li
      aria-label={`${rank}. ${match.fullName}`}
      className={`flex flex-col gap-3 rounded-2xl border bg-paper p-4 transition-shadow duration-500 sm:p-5 ${removed ? 'border-dashed border-line-strong' : 'border-line'} ${highlighted ? 'shadow-[0_0_0_3px_var(--color-brand)]' : ''}`}
    >
      <div className={`flex flex-col gap-3 ${removed ? 'opacity-70' : ''}`}>
        <div className="flex items-start gap-3">
          <span className="mt-2 w-6 flex-none text-center text-sm font-bold text-muted">
            {rank}
          </span>
          <span
            aria-hidden="true"
            className="flex size-10 flex-none items-center justify-center rounded-full bg-accent-tint text-sm font-bold text-accent-ink"
          >
            {initials(match.fullName)}
          </span>
          <div className="min-w-0 flex-1">
            <h4 className="font-bold text-heading [overflow-wrap:anywhere]">{match.fullName}</h4>
            <p className="text-sm text-muted">
              Cohort {match.cohortNumber ?? '?'}
              {match.trackName ? `, ${match.trackName}` : ''}
            </p>
          </div>
          <Score score={match.aiScore} />
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:pl-[76px]">
          <StatusPill tone={priorityTone(match)}>{priorityLine(match)}</StatusPill>
          <StatusPill tone={by === 'AI' ? 'cyan' : 'grey'}>
            {by === 'AI' ? 'Scored by AI' : by === 'Rules' ? 'Scored by rules' : 'Added by lead'}
          </StatusPill>
          {/* "Sent on ..." already says it was sent, so only an answer or a removal adds a pill */}
          {match.status !== 'Suggested' && match.status !== 'Sent' && (
            <StatusPill status={match.status} />
          )}
        </div>

        <div className="flex flex-col gap-3 sm:pl-[76px]">
          {reason && <p className="text-[15px] text-ink [overflow-wrap:anywhere]">{reason}</p>}

          {skills.length > 0 && (
            <ul id={skillsId} aria-label="Skills" className="flex flex-wrap items-center gap-1.5">
              {(allSkills ? skills : skills.slice(0, SHOWN_SKILLS)).map((skill) => {
                const named = inJd.has(skill.toLowerCase())
                return (
                  <li
                    key={skill}
                    className={`rounded-full px-2.5 py-1 text-[13px] ${named ? 'bg-brand-tint font-semibold text-brand-dark' : 'bg-paper-2 text-muted'}`}
                  >
                    {skill}
                    {named && <span className="sr-only">, in the JD</span>}
                  </li>
                )
              })}
              {hidden > 0 && (
                <li>
                  <button
                    type="button"
                    aria-expanded={allSkills}
                    aria-controls={skillsId}
                    aria-label={
                      allSkills
                        ? `Show fewer skills of ${match.fullName}`
                        : `Show ${hidden} more ${hidden === 1 ? 'skill' : 'skills'} of ${match.fullName}`
                    }
                    onClick={() => setAllSkills((open) => !open)}
                    className="min-h-7 cursor-pointer rounded-full border border-dashed border-line-strong px-2.5 py-1 text-[13px] font-semibold text-brand hover:border-brand hover:bg-brand-tint focus-visible:outline-2"
                  >
                    {allSkills ? 'Show less' : `+${hidden} more`}
                  </button>
                </li>
              )}
            </ul>
          )}

          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <div className="flex gap-1.5">
              <dt className="text-muted">Attendance</dt>
              <dd className={lowAttendance ? 'font-bold text-danger' : 'font-semibold'}>
                {match.attendanceRate === null ? 'No days yet' : `${match.attendanceRate}%`}
                {lowAttendance && `, under the ${minRate}% minimum`}
              </dd>
            </div>
            <div className="flex gap-1.5">
              <dt className="text-muted">Average grade</dt>
              <dd className="font-semibold">
                {match.averageGrade === null ? 'No grades yet' : `${match.averageGrade}%`}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {actions && (
        <div className="flex flex-wrap gap-2 border-t border-line pt-3 sm:pl-[76px]">
          <Button variant="secondary" icon={<FileIcon />} onClick={actions.onViewCv}>
            View CV <span className="sr-only">of {match.fullName}</span>
          </Button>
          {actions.onToggle && (
            <Button
              id={toggleButtonId(match.matchId)}
              variant="quiet"
              loading={actions.busy}
              disabled={actions.waiting}
              onClick={actions.onToggle}
            >
              {removed ? (
                <>
                  Put back on the list<span className="sr-only">: {match.fullName}</span>
                </>
              ) : (
                <>
                  Remove <span className="sr-only">{match.fullName} from the list</span>
                </>
              )}
            </Button>
          )}
        </div>
      )}
    </li>
  )
}

function priorityTone(match: Match): Tone {
  if (match.sentAt) return 'cyan'
  if (match.waitingFor) return 'amber'
  return match.group === 'B' ? 'grey' : 'green'
}

const RING = { green: 'text-ok', blue: 'text-brand', amber: 'text-warn' }

// A ring that fills with the score, its number in the middle and the fit word under it
function Score({ score }: { score: number | null }) {
  if (score === null) {
    return <span className="mt-2 flex-none text-sm text-muted">No score</span>
  }

  const band = fitBand(score)
  const radius = 20
  const around = 2 * Math.PI * radius
  return (
    <div className="flex flex-none flex-col items-center gap-0.5">
      <div className="relative size-12">
        <svg
          viewBox="0 0 48 48"
          className={`size-12 -rotate-90 ${RING[band.tone]}`}
          aria-hidden="true"
        >
          <circle cx="24" cy="24" r={radius} fill="none" strokeWidth="5" className="stroke-line" />
          <circle
            cx="24"
            cy="24"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={`${(around * score) / 100} ${around}`}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[15px] font-bold text-heading">
          {score}
          <span className="sr-only"> out of 100,</span>
        </span>
      </div>
      <span className={`text-xs font-semibold ${RING[band.tone]}`}>{band.label}</span>
    </div>
  )
}

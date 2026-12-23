// The CV panel (SCRUM-35): the lead reads one trainee's profile and CV next to the list, with the
// skills this JD names marked, then moves to the previous or next trainee without closing it.
// The lead can take the trainee off the list or put them back from here too.

import { useId, useState, type ReactNode } from 'react'
import { api } from '../../api/client'
import { Button, ErrorState, LoadingRows, SidePanel, StatusPill } from '../../components'
import { useApi } from '../../hooks/useApi'
import {
  firstName,
  fitBand,
  initials,
  priorityLine,
  reasonText,
  scoredBy,
  skillsJdFirst,
  type Match,
  type Notice,
  type TraineeProfile,
} from './matchingTypes'
import { markSkills } from './markSkills'
import { NoticeLine } from './SelectionBar'

// About a screen of CV text; a longer CV shows this much until it is opened
const FOLDED_LENGTH = 1500

export interface CvToggle {
  removed: boolean
  busy: boolean
  waiting: boolean
  onToggle: () => void
}

export function TraineeCvPanel({
  requestId,
  match,
  position,
  onPrevious,
  onNext,
  onClose,
  notice,
  undoBusy,
  onDismissNotice,
  toggle,
  minRate,
}: {
  requestId: number
  match: Match
  // The center's minimum, sent with the list
  minRate: number
  // Where this trainee is in the list, ex: 3 of 7
  position: { index: number; count: number }
  onPrevious?: () => void
  onNext?: () => void
  onClose: () => void
  // The page's last message, shown here too because the panel covers the bottom bar
  notice: Notice | null
  undoBusy: boolean
  onDismissNotice: () => void
  // Missing when the trainee can't change any more
  toggle?: CvToggle
}) {
  const profile = useApi(
    (signal) =>
      api.get<{ data: TraineeProfile }>(
        `/hiring-requests/${requestId}/trainees/${match.traineeId}`,
        { signal },
      ),
    [requestId, match.traineeId],
  )
  // The profile of the trainee shown now, never the one before while the next one loads
  const data = profile.data?.data.traineeId === match.traineeId ? profile.data.data : undefined

  return (
    <SidePanel
      open
      size="wide"
      title={`${match.fullName}'s CV`}
      onClose={onClose}
      footer={
        <>
          {/* Side by side on a phone too, so the CV keeps most of the screen */}
          <div className="grid grid-cols-2 gap-3 sm:flex">
            <Button variant="secondary" disabled={!onPrevious} onClick={onPrevious}>
              Previous trainee
            </Button>
            <Button variant="secondary" disabled={!onNext} onClick={onNext}>
              Next trainee
            </Button>
          </div>
          {toggle && (
            <Button
              variant={toggle.removed ? 'primary' : 'danger'}
              loading={toggle.busy}
              disabled={toggle.waiting}
              onClick={toggle.onToggle}
            >
              {toggle.removed ? 'Put back on the list' : 'Remove from the list'}
            </Button>
          )}
        </>
      }
    >
      <p className="text-sm text-muted">
        Trainee {position.index + 1} of {position.count} on this list
      </p>

      <NoticeLine notice={notice} undoBusy={undoBusy} onDismiss={onDismissNotice} />

      <Summary match={match} minRate={minRate} />

      {data ? (
        <Profile profile={data} match={match} />
      ) : profile.error ? (
        <ErrorState message={profile.error} onRetry={profile.reload} />
      ) : (
        <LoadingRows label={`Loading ${firstName(match.fullName)}'s CV`} />
      )}
    </SidePanel>
  )
}

// What the list already knows: who, where they stand, the score and the reason
function Summary({ match, minRate }: { match: Match; minRate: number }) {
  const by = scoredBy(match)
  const reason = reasonText(match)
  const low = match.attendanceRate !== null && match.attendanceRate < minRate

  return (
    <section aria-label="Summary" className="flex flex-col gap-4 rounded-2xl bg-paper-2 p-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-12 flex-none items-center justify-center rounded-full bg-accent-tint font-bold text-accent-ink"
        >
          {initials(match.fullName)}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold text-heading [overflow-wrap:anywhere]">
            {match.fullName}
          </h3>
          <p className="text-sm text-muted">
            Cohort {match.cohortNumber ?? '?'}
            {match.trackName ? `, ${match.trackName}` : ''}
          </p>
        </div>
        {match.aiScore !== null && (
          <p className="flex-none text-right">
            <span className="block text-2xl leading-none font-bold text-heading">
              {match.aiScore} <span className="sr-only">out of 100</span>
            </span>
            <span className="text-xs font-semibold text-muted">{fitBand(match.aiScore).label}</span>
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <StatusPill tone={match.waitingFor ? 'amber' : match.group === 'B' ? 'grey' : 'green'}>
          {priorityLine(match)}
        </StatusPill>
        <StatusPill tone={by === 'AI' ? 'cyan' : 'grey'}>
          {by === 'AI' ? 'Scored by AI' : by === 'Rules' ? 'Scored by rules' : 'Added by lead'}
        </StatusPill>
        {match.status !== 'Suggested' && <StatusPill status={match.status} />}
      </div>

      {reason && <p className="text-[15px] [overflow-wrap:anywhere]">{reason}</p>}

      <dl className="grid grid-cols-2 gap-3">
        <Fact label="Attendance">
          <span className={low ? 'text-danger' : ''}>
            {match.attendanceRate === null ? 'No days yet' : `${match.attendanceRate}%`}
            {low && `, under ${minRate}%`}
          </span>
        </Fact>
        <Fact label="Average grade">
          {match.averageGrade === null ? 'No grades yet' : `${match.averageGrade}%`}
        </Fact>
      </dl>
    </section>
  )
}

function Profile({ profile, match }: { profile: TraineeProfile; match: Match }) {
  const cvId = useId()
  const [unfolded, setUnfolded] = useState(false)
  const skills = skillsJdFirst(profile.skills, profile.jdSkills)
  const inJd = new Set(profile.jdSkills.map((skill) => skill.toLowerCase()))
  const cv = profile.cvText?.trim() ?? ''
  const long = cv.length > FOLDED_LENGTH
  const shown = long && !unfolded ? `${cv.slice(0, FOLDED_LENGTH).trimEnd()}…` : cv
  const name = firstName(match.fullName)

  return (
    <>
      {skills.length > 0 && (
        <Block title="Skills">
          <ul className="flex flex-wrap gap-1.5">
            {skills.map((skill) => {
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
          </ul>
        </Block>
      )}

      <Block title="Contact">
        <ul className="flex flex-col gap-1 text-[15px]">
          <li>
            <a
              href={`mailto:${profile.email}`}
              className="text-brand underline-offset-4 hover:underline [overflow-wrap:anywhere]"
            >
              {profile.email}
            </a>
          </li>
          {profile.phone && (
            <li>
              <a
                href={`tel:${profile.phone.replace(/\s/g, '')}`}
                className="text-brand underline-offset-4 hover:underline"
              >
                {profile.phone}
              </a>
            </li>
          )}
          {profile.githubUrl && (
            <li>
              <a
                href={profile.githubUrl}
                target="_blank"
                rel="noreferrer"
                className="text-brand underline-offset-4 hover:underline [overflow-wrap:anywhere]"
              >
                GitHub <span className="sr-only">(opens in a new tab)</span>
              </a>
            </li>
          )}
        </ul>
      </Block>

      {profile.bio?.trim() && (
        <Block title="About">
          <p className="text-[15px] leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">
            {profile.bio.trim()}
          </p>
        </Block>
      )}

      <Block
        title="CV"
        action={
          profile.cvUrl && (
            <a
              href={profile.cvUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2"
            >
              Open the PDF <span className="sr-only">of {match.fullName}'s CV, in a new tab</span>
            </a>
          )
        }
      >
        {cv ? (
          <>
            <p
              id={cvId}
              className="rounded-control border border-line p-4 text-[15px] leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]"
            >
              {markSkills(shown, profile.jdSkills)}
            </p>
            {long && (
              <button
                type="button"
                aria-expanded={unfolded}
                aria-controls={cvId}
                onClick={() => setUnfolded((value) => !value)}
                className="min-h-11 cursor-pointer self-start font-semibold text-brand underline-offset-4 hover:underline"
              >
                {unfolded ? 'Show less' : 'Show the full CV'}
              </button>
            )}
          </>
        ) : profile.cvUrl ? (
          <p className="text-sm text-muted">
            The text of this CV couldn't be read. Open the PDF to read it.
          </p>
        ) : (
          <p className="rounded-control bg-paper-2 px-4 py-3 text-sm text-muted">
            {name} hasn't uploaded a CV yet.
          </p>
        )}
      </Block>
    </>
  )
}

function Block({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 border-t border-line pt-4">
      <div className="flex items-center justify-between gap-3">
        <h4 id={id} className="text-sm font-bold text-heading">
          {title}
        </h4>
        {action}
      </div>
      {children}
    </section>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-0.5 font-semibold">{children}</dd>
    </div>
  )
}

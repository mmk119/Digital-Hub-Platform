import { useId, useState } from 'react'
import { EmptyState, StatusPill } from '../../components'
import type { TraineeProfile } from './types'

const card = 'min-w-0 space-y-2 rounded-2xl border border-line p-5'
const label = 'text-sm font-semibold text-muted'

function Overview({ trainee }: { trainee: TraineeProfile }) {
  const { attendanceRate, belowMinimum, minRate, placementStatus, email, phone, bio, githubUrl } =
    trainee
  // The API decides, with the center's minimum, so this matches the summary and the list
  const lowAttendance = belowMinimum
  const github = githubUrl && /^https:\/\/github\.com\/[\w-]+\/?$/i.test(githubUrl)
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <section className={card}>
          <h2 className={label}>Attendance</h2>
          {attendanceRate === null ? (
            <p>No attendance yet.</p>
          ) : (
            <>
              <p className={`text-3xl font-bold ${lowAttendance ? 'text-danger' : 'text-heading'}`}>
                {attendanceRate}%
              </p>
              <div aria-hidden="true" className="h-3 rounded-full bg-paper-2">
                <div
                  className={`h-full rounded-full ${lowAttendance ? 'bg-danger' : 'bg-accent'}`}
                  style={{ width: `${attendanceRate}%` }}
                />
              </div>
              {lowAttendance && <p className="text-sm text-danger">Below {minRate}%</p>}
            </>
          )}
        </section>
        <section className={card}>
          <h2 className={label}>Email</h2>
          <a
            className="block text-brand underline focus-visible:outline-2"
            href={`mailto:${email}`}
          >
            {email}
          </a>
        </section>
        <section className={card}>
          <h2 className={label}>Phone</h2>
          <p>{phone || 'Not provided'}</p>
        </section>
        <section className={card}>
          <h2 className={label}>Placement</h2>
          <StatusPill status={placementStatus || 'Not matched yet'} />
        </section>
      </div>
      <section className={card}>
        <h2 className="font-bold text-heading">Bio</h2>
        <p className="whitespace-pre-line">{bio || 'No bio added yet.'}</p>
        <p>
          GitHub ·{' '}
          {github && githubUrl ? (
            <a
              href={githubUrl}
              className="text-brand underline focus-visible:outline-2"
              target="_blank"
              rel="noopener noreferrer"
            >
              {githubUrl}
            </a>
          ) : (
            githubUrl || 'Not provided'
          )}
        </p>
      </section>
    </div>
  )
}

const tabs = ['Overview', 'CV']

export function ProfileDetails({ trainee }: { trainee: TraineeProfile }) {
  const id = useId()
  const [active, setActive] = useState(0)
  return (
    <section aria-label="Profile details">
      <div role="tablist" aria-label="Profile details" className="flex items-end gap-1 pl-2">
        {tabs.map((tab, index) => (
          <button
            type="button"
            key={tab}
            role="tab"
            id={`${id}-tab-${index}`}
            aria-selected={active === index}
            aria-controls={`${id}-panel-${index}`}
            tabIndex={active === index ? 0 : -1}
            onClick={() => setActive(index)}
            onKeyDown={(event) => {
              const targets: Record<string, number> = {
                ArrowRight: (index + 1) % tabs.length,
                ArrowLeft: (index + tabs.length - 1) % tabs.length,
                Home: 0,
                End: tabs.length - 1,
              }
              const next = targets[event.key]
              if (next === undefined) return
              event.preventDefault()
              setActive(next)
              document.getElementById(`${id}-tab-${next}`)?.focus()
            }}
            className={`relative -mb-px cursor-pointer rounded-t-xl border border-line px-5 py-3 font-semibold focus-visible:outline-2 focus-visible:outline-brand ${active === index ? 'border-b-paper bg-paper text-heading' : 'bg-paper-2 text-muted hover:text-brand'}`}
          >
            {tab}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`${id}-panel-0`}
        aria-labelledby={`${id}-tab-0`}
        hidden={active !== 0}
        tabIndex={0}
        className="rounded-2xl border border-line bg-paper p-4 sm:p-6"
      >
        <Overview trainee={trainee} />
      </div>
      <div
        role="tabpanel"
        id={`${id}-panel-1`}
        aria-labelledby={`${id}-tab-1`}
        hidden={active !== 1}
        tabIndex={0}
        className="rounded-2xl border border-line bg-paper p-4 sm:p-6"
      >
        {trainee.cvFileName ? (
          <section className={card}>
            <h2 className={label}>Current CV</h2>
            {/* The stored file has a random name, so we don't show it */}
            <p className="font-semibold">CV (PDF) uploaded</p>
          </section>
        ) : (
          <EmptyState title="No CV uploaded yet" />
        )}
      </div>
    </section>
  )
}

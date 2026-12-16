import { useState } from 'react'
import { EmptyState, StatusPill } from '../../components'
import type { TraineeProfile } from './types'

const card = 'min-w-0 space-y-2 rounded-2xl border border-line p-5'
const label = 'text-sm font-semibold text-muted'

function Overview({ trainee }: { trainee: TraineeProfile }) {
  const { attendanceRate, placementStatus, email, phone, bio, githubUrl } = trainee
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
              <p className="text-3xl font-bold text-heading">{attendanceRate}%</p>
              <div aria-hidden="true" className="h-3 rounded-full bg-paper-2">
                <div
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${attendanceRate}%` }}
                />
              </div>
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

export function ProfileDetails({ trainee }: { trainee: TraineeProfile }) {
  const [active, setActive] = useState('Overview')
  return (
    <section aria-label="Profile details">
      <div className="flex items-end gap-1 pl-2">
        {['Overview', 'CV'].map((tab) => (
          <button
            type="button"
            key={tab}
            aria-pressed={active === tab}
            aria-controls="profile-content"
            onClick={() => setActive(tab)}
            className={`relative -mb-px cursor-pointer rounded-t-xl border border-line px-5 py-3 font-semibold focus-visible:outline-2 focus-visible:outline-brand ${active === tab ? 'border-b-paper bg-paper text-heading' : 'bg-paper-2 text-muted hover:text-brand'}`}
          >
            {tab}
          </button>
        ))}
      </div>
      <div id="profile-content" className="rounded-2xl border border-line bg-paper p-4 sm:p-6">
        {active === 'Overview' ? (
          <Overview trainee={trainee} />
        ) : trainee.cvFileName ? (
          <section className={card}>
            <h2 className={label}>Current CV</h2>
            <p className="font-semibold">{trainee.cvFileName}</p>
          </section>
        ) : (
          <EmptyState title="No CV uploaded yet" />
        )}
      </div>
    </section>
  )
}

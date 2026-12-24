// Owner: Mohammad. SCRUM-95, design screen 2: how The Digital Hub is doing today.
// The first page the director and the admin see. The API counts everything in one snapshot;
// the admin gets no hiring or placement parts, so those cards and lists don't show for her.

import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { ErrorState } from '../../components'
import { useApi } from '../../hooks/useApi'
import {
  Card,
  CohortsCard,
  Motif,
  NeedsAttention,
  RecentPlacements,
  StatCards,
  WeekCard,
} from './OverviewSections'
import { beirutHour, greeting, type Overview } from './overviewTypes'

// Grey shapes of the cards while the numbers load, so the page doesn't jump
function OverviewLoading() {
  const bar = 'block animate-pulse rounded-full bg-[#E3E9F2]'
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading the overview"
      className="flex flex-col gap-6"
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((card) => (
          <div
            key={card}
            className="flex flex-col gap-3 rounded-card border border-line bg-paper px-6 py-5"
          >
            <span className={`${bar} h-3.5 w-2/3`} />
            <span className={`${bar} h-7 w-1/3`} />
            <span className={`${bar} h-3.5 w-1/2`} />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-6">
        {['flex-[999_1_560px]', 'flex-[1_1_340px]'].map((width) => (
          <div
            key={width}
            className={`${width} flex min-w-0 flex-col gap-4 rounded-card border border-line bg-paper p-6`}
          >
            {[0, 1, 2, 3].map((line) => (
              <span key={line} className={`${bar} h-3.5`} style={{ width: `${80 - line * 10}%` }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export default function OverviewPage() {
  const { user } = useAuth()
  const overview = useApi((signal) => api.get<{ data: Overview }>('/overview', { signal }), [])
  const data = overview.data?.data
  const name = user?.fullName.trim().split(/\s+/)[0]

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start gap-3.5">
        <Motif />
        <div className="flex flex-col gap-1">
          <p className="text-[26px] leading-tight font-extrabold text-heading">
            {greeting(beirutHour())}
            {name ? `, ${name}` : ''}
          </p>
          <p className="text-muted">Here's how The Digital Hub is doing today.</p>
        </div>
      </div>

      {!data && overview.error ? (
        <Card title="Overview">
          <ErrorState
            title="We couldn't load the overview"
            message="Check your internet connection, then try again."
            onRetry={overview.reload}
          />
        </Card>
      ) : !data ? (
        <OverviewLoading />
      ) : (
        <>
          <StatCards data={data} />
          <div className="flex flex-wrap items-start gap-6">
            <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
              <CohortsCard data={data} />
              <WeekCard data={data} />
            </div>
            <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-6">
              <NeedsAttention data={data} />
              {data.recentPlacements && <RecentPlacements placements={data.recentPlacements} />}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

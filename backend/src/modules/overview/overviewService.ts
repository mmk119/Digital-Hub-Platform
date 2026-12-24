// Overview module service: puts the overview queries together for the director and the admin.
// Every part is read in one snapshot, so the numbers on the page always agree with each other.
// The admin doesn't work on hiring or placement, so those parts are null and never read.
import type { PoolClient } from 'pg'
import { withReadSnapshot } from '../../db/transaction'
import type { UserRole } from '../../middleware/auth'
import {
  overviewRepository as repo,
  type CohortRow,
  type Counted,
  type LowAttendanceTrainee,
  type PendingAbsenceRequest,
  type RecentPlacement,
  type TodayCounts,
  type WaitingHiringRequest,
  type WeekDay,
} from './overviewRepository'

type HiringParts = Awaited<ReturnType<typeof repo.findHiringRequests>>
type PlacementParts = Awaited<ReturnType<typeof repo.findPlacements>>

export interface OverviewParts {
  training: Awaited<ReturnType<typeof repo.findTrainingCohorts>>
  today: TodayCounts | null
  cohorts: CohortRow[]
  lowAttendance: Awaited<ReturnType<typeof repo.findLowAttendance>>
  absenceRequests: Counted<PendingAbsenceRequest>
  hiring: HiringParts | null
  placements: PlacementParts | null
}

export interface Overview {
  traineesInTraining: {
    total: number
    cohorts: { cohortId: number; cohortNumber: number; trackName: string }[]
  }
  today: TodayCounts | null
  // Director only: null for the admin
  openHiringRequests: { total: number; waitingForMatching: number } | null
  placedThisYear: PlacementParts['thisYear'] | null
  cohorts: CohortRow[]
  // Monday to Friday of this week, for each cohort in training
  week: { cohortId: number; cohortNumber: number; traineeCount: number; days: WeekDay[] }[]
  needsAttention: {
    minRate: number
    lowAttendance: Counted<LowAttendanceTrainee>
    absenceRequests: Counted<PendingAbsenceRequest>
    waitingForMatching: Counted<WaitingHiringRequest> | null
  }
  recentPlacements: RecentPlacement[] | null
}

// Only the director reads the hiring and placement parts
export async function readParts(role: UserRole, db: PoolClient): Promise<OverviewParts> {
  const director = role === 'Director'
  return {
    training: await repo.findTrainingCohorts(db),
    today: await repo.findToday(db),
    cohorts: await repo.findCohorts(db),
    lowAttendance: await repo.findLowAttendance(db),
    absenceRequests: await repo.findPendingAbsenceRequests(db),
    hiring: director ? await repo.findHiringRequests(db) : null,
    placements: director ? await repo.findPlacements(db) : null,
  }
}

// The JSON the page gets, ex: the trainees in training added up over the cohorts in training
export function buildOverview(parts: OverviewParts): Overview {
  const { training, lowAttendance, hiring, placements } = parts
  const { minRate, ...low } = lowAttendance
  return {
    traineesInTraining: {
      total: training.reduce((sum, cohort) => sum + cohort.traineeCount, 0),
      cohorts: training.map(({ cohortId, cohortNumber, trackName }) => ({
        cohortId,
        cohortNumber,
        trackName,
      })),
    },
    today: parts.today,
    openHiringRequests: hiring
      ? { total: hiring.open, waitingForMatching: hiring.waitingForMatching.total }
      : null,
    placedThisYear: placements?.thisYear ?? null,
    cohorts: parts.cohorts,
    week: training.map(({ cohortId, cohortNumber, traineeCount, week }) => ({
      cohortId,
      cohortNumber,
      traineeCount,
      days: week,
    })),
    needsAttention: {
      minRate,
      lowAttendance: low,
      absenceRequests: parts.absenceRequests,
      waitingForMatching: hiring?.waitingForMatching ?? null,
    },
    recentPlacements: placements?.recent ?? null,
  }
}

export const overviewService = {
  async getOverview(role: UserRole): Promise<Overview> {
    return withReadSnapshot(async (db) => buildOverview(await readParts(role, db)))
  },
}

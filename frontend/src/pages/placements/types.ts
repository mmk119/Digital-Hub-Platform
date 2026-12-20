export type PlacementOutcome = 'InInternship' | 'Kept' | 'NotKept' | 'Left'

export type PlacementTrack = {
  trackId: number
  trackName: string
}

export type PlacementTrainee = {
  traineeId: number
  traineeName: string
  cohortId: number | null
  cohortNumber: number | null
  tracks: PlacementTrack[]
}

export type NotMatchedTrainee = PlacementTrainee & {
  enrollmentStatus: 'InTraining' | 'Graduated'
}

export type MatchedTrainee = PlacementTrainee & {
  matchId: number
  hiringRequestId: number
  companyId: number
  companyName: string
  roleTitle: string
  sentAt: string
}

export type WorkingTrainee = PlacementTrainee & {
  placementId: number
  matchId: number
  hiringRequestId: number
  companyId: number
  companyName: string
  roleTitle: string
  startDate: string
  endDate: string | null
  outcome: PlacementOutcome
}

export type PlacementGroup<T> = {
  count: number
  items: T[]
}

export type PlacementOverview = {
  notMatched: PlacementGroup<NotMatchedTrainee>
  matched: PlacementGroup<MatchedTrainee>
  working: PlacementGroup<WorkingTrainee>
}

export type PlacementOutcomeBody = {
  outcome: PlacementOutcome
  endDate: string | null
}

export type PlacementRecord = {
  placementId: number
  matchId: number
  startDate: string
  endDate: string | null
  outcome: PlacementOutcome
  updatedAt: string
}

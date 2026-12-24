// Cohort pages: the shapes the cohorts API sends back, and the words people see.

import { beirutToday } from '../overview/overviewTypes'

export type CohortStatus = 'Upcoming' | 'InTraining' | 'Closed'
export type StaffPosition = 'Lead' | 'Instructor' | 'Assistant'
export type EnrollmentStatus = 'Enrolled' | 'InTraining' | 'Graduated' | 'Dropped'

export const COHORT_STATUSES: CohortStatus[] = ['Upcoming', 'InTraining', 'Closed']
export const POSITIONS: StaffPosition[] = ['Lead', 'Instructor', 'Assistant']
export const ENROLLMENT_STATUSES: EnrollmentStatus[] = [
  'Enrolled',
  'InTraining',
  'Graduated',
  'Dropped',
]

export interface Track {
  trackId: number
  trackName: string
  // Full stack and Mobile development are cohort tracks; English and Life skills are subjects
  isCohortTrack: boolean
}

export interface Cohort {
  cohortId: number
  cohortNumber: number
  // One track per cohort: every trainee in it studies this track
  trackId: number
  trackName: string
  startDate: string
  endDate: string
  status: CohortStatus
  traineeCount: number
  // The Lead on the cohort's own track
  leadTrainer: string | null
  averageAttendance: number | null
}

export interface CohortStaffMember {
  cohortStaffId: number
  userId: number
  fullName: string
  trackId: number
  trackName: string
  position: StaffPosition
}

export interface CohortTrainee {
  enrollmentId: number
  userId: number
  fullName: string
  email: string
  status: EnrollmentStatus
  joinedAt: string
  attendanceRate: number | null
}

export interface CohortDetail extends Cohort {
  staff: CohortStaffMember[]
  trainees: CohortTrainee[]
  // The center's attendance minimum (Settings): a trainee under it is flagged
  minRate: number
}

export const POSITION_LABELS: Record<StaffPosition, string> = {
  Lead: 'Lead trainer',
  Instructor: 'Instructor',
  Assistant: 'Assistant trainer',
}

export function cohortName(cohort: { cohortNumber: number }): string {
  return `Cohort ${cohort.cohortNumber}`
}

// Shown until GET /api/tracks answers, so the select is never empty
export const DEFAULT_TRACK: Track = { trackId: 1, trackName: 'Full stack', isCohortTrack: true }

// The tracks a whole cohort can study, for the cohort form and the filters
export function cohortTracks(tracks: Track[] | undefined): Track[] {
  return tracks?.filter((track) => track.isCohortTrack) ?? [DEFAULT_TRACK]
}

// Dates come as 2026-10-15; read them as UTC so the day never shifts
const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

export function formatDate(date: string): string {
  return dateFormat.format(new Date(`${date}T00:00:00Z`))
}

// "Oct 15, 2026 to Feb 12, 2027"
export function cohortDates(cohort: { startDate: string; endDate: string }): string {
  return `${formatDate(cohort.startDate)} to ${formatDate(cohort.endDate)}`
}

// The add trainee form starts on today, moved inside the cohort's dates when today is outside them
export function defaultJoinDate(
  cohort: { startDate: string; endDate: string },
  today = beirutToday(),
): string {
  if (today < cohort.startDate) {
    return cohort.startDate
  }
  return today > cohort.endDate ? cohort.endDate : today
}

export function percent(value: number | null): string {
  return value === null ? 'No data yet' : `${value}%`
}

// "MK" for Mohammad Kassem
export function initials(fullName: string): string {
  const names = fullName.trim().split(/\s+/)
  const first = names[0]?.charAt(0) ?? ''
  const last = names.length > 1 ? (names.at(-1)?.charAt(0) ?? '') : ''
  return (first + last).toUpperCase()
}

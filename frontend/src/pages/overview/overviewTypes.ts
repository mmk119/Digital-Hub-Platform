// Overview page: the shape GET /api/overview sends back, and the words built from it.

import type { CohortStatus } from '../cohorts/cohortTypes'

export interface WeekDay {
  date: string
  // null until a trainer takes attendance that day
  presentOrLate: number | null
  total: number | null
}

export interface Counted<T> {
  // Every row, even past the 5 the list sends
  total: number
  items: T[]
}

export interface LowAttendanceTrainee {
  traineeId: number
  fullName: string
  cohortId: number
  cohortNumber: number
  rate: number
}

export interface PendingAbsence {
  absenceRequestId: number
  traineeId: number
  fullName: string
  startDate: string
  endDate: string
}

export interface WaitingRequest {
  hiringRequestId: number
  companyName: string
  roleTitle: string
  developersNeeded: number
  status: 'Open' | 'Matching'
}

export type PlacementOutcome = 'InInternship' | 'Kept' | 'NotKept' | 'Left'

export interface RecentPlacement {
  placementId: number
  traineeId: number
  fullName: string
  companyName: string
  startDate: string
  outcome: PlacementOutcome
}

export interface Overview {
  traineesInTraining: {
    total: number
    cohorts: { cohortId: number; cohortNumber: number; trackName: string }[]
  }
  today: {
    date: string
    presentOrLate: number
    absent: number
    excused: number
    total: number
    notTakenCohorts: number[]
  } | null
  // The director only: null for the admin
  openHiringRequests: { total: number; waitingForMatching: number } | null
  placedThisYear: {
    total: number
    kept: number
    inInternship: number
    notKept: number
    left: number
  } | null
  cohorts: {
    cohortId: number
    cohortNumber: number
    trackName: string
    status: CohortStatus
    startDate: string
    endDate: string
    traineeCount: number
  }[]
  week: { cohortId: number; cohortNumber: number; traineeCount: number; days: WeekDay[] }[]
  needsAttention: {
    minRate: number
    lowAttendance: Counted<LowAttendanceTrainee>
    absenceRequests: Counted<PendingAbsence>
    waitingForMatching: Counted<WaitingRequest> | null
  }
  recentPlacements: RecentPlacement[] | null
}

// "Good morning" before noon, "Good afternoon" before 6 pm, then "Good evening"
export function greeting(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

// "1 trainee", "2 trainees"
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`
}

// "Lina", "Lina and Dana", "Lina, Dana and Ali", or "Lina, Dana and 3 others" when there are more
export function joinNames(names: string[], total = names.length): string {
  const others = total - names.length
  const parts = others > 0 ? [...names, plural(others, 'other')] : names
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}

// "Cohort 4", "Cohorts 4 and 6"
export function cohortNumbers(numbers: number[]): string {
  if (numbers.length === 0) return ''
  return `${numbers.length === 1 ? 'Cohort' : 'Cohorts'} ${joinNames(numbers.map(String))}`
}

// "40%", "66.7%"
export function rate(value: number): string {
  return `${value}%`
}

// Today in Beirut as 2026-12-23, to tell a past day that was never taken from one still to come
export function beirutToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Beirut' }).format(now)
}

// The hour in Beirut, for the greeting
export function beirutHour(now = new Date()): number {
  return Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Beirut',
      hour: 'numeric',
      hourCycle: 'h23',
    }).format(now),
  )
}

// "Mon" and "Dec 21" for 2026-12-21, read as UTC so the day never shifts
const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' })
const monthDay = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

export function dayNames(date: string): { weekday: string; monthDay: string } {
  const value = new Date(`${date}T00:00:00Z`)
  return { weekday: weekday.format(value), monthDay: monthDay.format(value) }
}

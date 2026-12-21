// AI matching pages: the shapes the matching API sends back, and the words people see.

import type { HiringStatus } from '../companies/types'

export type MatchStatus = 'Suggested' | 'Removed' | 'Sent' | 'Accepted' | 'NotAccepted'

// A: never sent to a company. B: sent before, not accepted. C: waiting for another company now.
export type PriorityGroup = 'A' | 'B' | 'C'

// Below this attendance rate a trainee ranks lower (the center's rule)
export const ATTENDANCE_MINIMUM = 80

// Matching only runs while the request is Open or Matching
export const CAN_RUN: HiringStatus[] = ['Open', 'Matching']

export interface MatchingRequest {
  hiringRequestId: number
  companyName: string
  companyField: string | null
  roleTitle: string
  developersNeeded: number
  deadline: string | null
  status: HiringStatus
  jdText: string | null
  jdUrl: string
}

export interface Match {
  matchId: number
  traineeId: number
  fullName: string
  cohortNumber: number | null
  trackName: string | null
  source: 'AI' | 'Lead'
  status: MatchStatus
  aiScore: number | null
  aiReason: string | null
  group: PriorityGroup
  waitingFor: string | null
  attendanceRate: number | null
  averageGrade: number | null
  sentAt: string | null
  answeredAt: string | null
  createdAt: string
}

export interface MatchingList {
  request: MatchingRequest
  // Already in the order the lead should see
  matches: Match[]
}

export interface MatchingRun extends MatchingList {
  // candidates: how many the AI scored; suggested: how many were saved (the trainees needed plus 2)
  run: { usedAi: boolean; candidates: number; suggested: number; message: string | null }
}

// The first line under a trainee's name: why they are where they are in the list
export function priorityLine(match: Match): string {
  // Once sent on this request, that is the news, not the priority it was ranked by
  if (match.sentAt) {
    return `Sent on ${formatDate(match.sentAt)}`
  }
  if (match.waitingFor) {
    return `Waiting for ${match.waitingFor}'s answer`
  }
  return match.group === 'B' ? 'Sent to a company before, not accepted' : 'Never sent to a company'
}

// "MK" for Mohammad Kassem
export function initials(fullName: string): string {
  const names = fullName.trim().split(/\s+/)
  return ((names[0]?.[0] ?? '') + (names.length > 1 ? (names.at(-1)?.[0] ?? '') : '')).toUpperCase()
}

// Dates come as 2026-12-21; read them as UTC so the day never shifts
const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

export function formatDate(value: string): string {
  return dateFormat.format(new Date(`${value.slice(0, 10)}T00:00:00Z`))
}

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
  // null when the JD was pasted as text, so there is no file to open
  jdUrl: string | null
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
  // The trainee's skills, and the ones this JD names
  skills: string[]
  jdSkills: string[]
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

// Strong from 80, good from 60 (the score the ranking calls a fit), weak below
export function fitBand(score: number): { label: string; tone: 'green' | 'blue' | 'amber' } {
  if (score >= 80) return { label: 'Strong fit', tone: 'green' }
  if (score >= 60) return { label: 'Good fit', tone: 'blue' }
  return { label: 'Weak fit', tone: 'amber' }
}

// When the AI didn't answer, the reason starts with "Rules only:"
const RULES_PREFIX = 'Rules only: '

export function scoredBy(match: Match): 'AI' | 'Rules' | 'Lead' {
  if (match.source === 'Lead') return 'Lead'
  return match.aiReason?.startsWith(RULES_PREFIX) ? 'Rules' : 'AI'
}

// The reason without the "Rules only:" label, which the card shows as a pill instead
export function reasonText(match: Match): string | null {
  return match.aiReason?.replace(RULES_PREFIX, '') ?? null
}

// The JD skills the listed trainees have, the most common first, ex: React (5)
export function jdSkillCounts(matches: Match[]): { skill: string; count: number }[] {
  const counts = new Map<string, { skill: string; count: number }>()
  for (const match of matches) {
    for (const skill of match.jdSkills) {
      const key = skill.toLowerCase()
      const entry = counts.get(key) ?? { skill, count: 0 }
      entry.count += 1
      counts.set(key, entry)
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill))
}

// "in 25 days", "today" or "passed 3 days ago", counted in whole days
export function deadlineNote(deadline: string, today = new Date()): string {
  const day = 24 * 60 * 60 * 1000
  const due = Date.parse(`${deadline.slice(0, 10)}T00:00:00Z`)
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  const days = Math.round((due - now) / day)
  if (days === 0) return 'today'
  if (days > 0) return `in ${days} ${days === 1 ? 'day' : 'days'}`
  return `passed ${-days} ${days === -1 ? 'day' : 'days'} ago`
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

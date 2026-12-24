// AI matching pages: the shapes the matching API sends back, and the words people see.

import type { HiringStatus } from '../companies/types'

export type MatchStatus = 'Suggested' | 'Removed' | 'Sent' | 'Accepted' | 'NotAccepted'

// A: never sent to a company. B: sent before, not accepted. C: waiting for another company now.
export type PriorityGroup = 'A' | 'B' | 'C'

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
  // The center's minimum (Settings): under it a trainee ranks lower and the card says so
  minRate: number
  // Already in the order the lead should see
  matches: Match[]
}

// A trainee the lead can add from the search box (GET /hiring-requests/:id/trainees)
export interface AddableTrainee {
  traineeId: number
  fullName: string
  cohortId: number
  cohortNumber: number | null
  trackName: string | null
  group: PriorityGroup
  waitingFor: string | null
  attendanceRate: number | null
  averageGrade: number | null
  skills: string[]
  jdSkills: string[]
}

// A cohort the All trainees panel can filter by, with how many of its trainees can be added
export interface AddableCohort {
  cohortId: number
  cohortNumber: number | null
  trackName: string | null
  trainees: number
}

export interface AddableList {
  // Best first, at most the limit asked for (20 when none)
  trainees: AddableTrainee[]
  // How many pass the search and filters in all
  total: number
  // How many could be added before any filter
  matchable: number
  // Where those come from, newest first; filters don't change it, so the choices stay put
  cohorts: AddableCohort[]
  // The center's minimum (Settings)
  minRate: number
}

// The filters of the All trainees panel (SCRUM-102)
export interface TraineeFilters {
  search: string
  cohortId: string
  skill: string
  goodAttendance: boolean
  neverSent: boolean
}

export const NO_FILTERS: TraineeFilters = {
  search: '',
  cohortId: '',
  skill: '',
  goodAttendance: false,
  neverSent: false,
}

export function hasFilters(filters: TraineeFilters): boolean {
  return (
    filters.search.trim() !== '' ||
    filters.cohortId !== '' ||
    filters.skill.trim() !== '' ||
    filters.goodAttendance ||
    filters.neverSent
  )
}

// The query the API takes; blank filters are left out by the client. Good attendance means at
// least the center's minimum, the one the list sends, as it is (80.5 stays 80.5)
export function filterQuery(filters: TraineeFilters, limit: number, minRate: number) {
  return {
    search: filters.search.trim(),
    cohortId: filters.cohortId,
    skill: filters.skill.trim(),
    minAttendance: filters.goodAttendance ? minRate : undefined,
    neverSent: filters.neverSent ? 'true' : undefined,
    limit,
  }
}

// "Cohort 4, Full stack (14)"
export function cohortLabel(cohort: AddableCohort): string {
  const name = `Cohort ${cohort.cohortNumber ?? '?'}${cohort.trackName ? `, ${cohort.trackName}` : ''}`
  return `${name} (${cohort.trainees})`
}

// One trainee's profile and CV, for the panel next to the list
export interface TraineeProfile {
  traineeId: number
  fullName: string
  email: string
  phone: string | null
  githubUrl: string | null
  bio: string | null
  // The text read from the CV when it was uploaded
  cvText: string | null
  // The PDF, or null when no file was uploaded
  cvUrl: string | null
  cohortNumber: number | null
  trackName: string | null
  skills: string[]
  jdSkills: string[]
}

// POST /hiring-requests/:id/matching/send: the sent list and how many went
export interface SentList extends MatchingList {
  sent: number
}

export interface MatchingRun extends MatchingList {
  // candidates: how many the AI scored; suggested: how many were saved (the trainees needed plus 2)
  run: { usedAi: boolean; candidates: number; suggested: number; message: string | null }
}

// The last thing the lead did, shown in the bottom bar (and in the CV panel when it's open)
export interface Notice {
  // A new id each time, so the same words twice still show and hide again
  id: number
  tone: 'ok' | 'info' | 'error'
  text: string
  // Only after a removal: puts the trainee back
  undo?: () => void
}

// The lead can only take out or put back trainees who weren't sent yet
export function canChange(match: Match): boolean {
  return match.status === 'Suggested' || match.status === 'Removed'
}

// The id of a card's Remove / Put back button: the page puts the focus back on it after a
// change moves the card to another group
export const toggleButtonId = (matchId: number) => `match-${matchId}-toggle`

// The line in the bottom bar under "4 selected, 3 needed"
export function selectionNote(
  selected: number,
  needed: number,
): { text: string; tone: 'ok' | 'warn' | 'info' } {
  if (selected < needed) {
    const missing = needed - selected
    return {
      text: `Add ${missing} more to fill every place.`,
      tone: 'warn',
    }
  }
  if (selected === needed) {
    return { text: 'Every place has a trainee.', tone: 'ok' }
  }
  const spare = selected - needed
  return {
    text: `${spare} ${spare === 1 ? 'backup' : 'backups'} in case one isn't accepted.`,
    tone: 'info',
  }
}

// "2 trainees", "1 trainee"
export function trainees(count: number): string {
  return `${count} ${count === 1 ? 'trainee' : 'trainees'}`
}

// What the send dialog says about the number sent against the places the company has
export function sendNote(sending: number, needed: number): string {
  if (sending < needed) {
    return `The company asked for ${needed}. You're sending ${sending}.`
  }
  if (sending === needed) {
    return needed === 1 ? 'One trainee for the one place.' : `One for each of the ${needed} places.`
  }
  const spare = sending - needed
  return `${needed} ${needed === 1 ? 'place' : 'places'}, so ${spare} ${spare === 1 ? 'is a backup' : 'are backups'}. The company picks.`
}

// The first line under a trainee's name: why they are where they are in the list
export function priorityLine(
  match: Pick<Match, 'group' | 'waitingFor'> & { sentAt?: string | null },
): string {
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

// "Bilal" for Bilal Odeh, for short messages
export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName
}

// The trainee's skills with the JD ones first, so the reason to pick them shows first
export function skillsJdFirst(skills: string[], jdSkills: string[]): string[] {
  const inJd = new Set(jdSkills.map((skill) => skill.toLowerCase()))
  return [...jdSkills, ...skills.filter((skill) => !inJd.has(skill.toLowerCase()))]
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

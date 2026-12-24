// Matching module rules: the parts with no database and no network, so unit tests cover them.
// The AI only judges how well a trainee fits the JD. Fairness (who goes first) is decided here.

// A: never sent to any company. B: sent before, not accepted. C: waiting for another company now.
export type PriorityGroup = 'A' | 'B' | 'C'

// Below the center's minimum (min_attendance_rate in Settings) a trainee ranks lower inside their
// band; this is the minimum when Settings has none
export const MIN_ATTENDANCE = 80

// A never sent or sent before trainee goes first only with at least this fit
export const STRONG_FIT = 60

// The most candidates the AI reads in one run
export const MAX_CANDIDATES = 20

// A run saves the trainees needed plus this many, so the lead has a few to choose from
export const EXTRA_SUGGESTIONS = 2

// What the CV and bio are cut to before they leave our server
const MAX_TEXT = 2500

export interface Candidate {
  traineeId: number
  fullName: string
  email: string
  phone: string | null
  skills: string | null
  bio: string | null
  cvText: string | null
  trackName: string | null
  enrollmentStatus: 'InTraining' | 'Graduated'
  group: PriorityGroup
  waitingFor: string | null
  attendanceRate: number | null
  averageGrade: number | null
}

export interface ScoredCandidate {
  traineeId: number
  score: number
  reason: string
}

// What the AI sees for one trainee: no name, no contact details, no database id
export interface AnonymousProfile {
  id: string
  track: string | null
  status: 'In training' | 'Graduated'
  skills: string[]
  bio: string
  cv: string
  attendanceRate: number | null
  averageGrade: number | null
}

export function splitSkills(skills: string | null): string[] {
  return (skills ?? '')
    .split(/[,;\n]/)
    .map((skill) => skill.trim())
    .filter(Boolean)
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// "Node.js" is found in "React, Node.js and SQL", but "Java" is not found in "JavaScript"
function mentions(text: string, word: string): boolean {
  return new RegExp(`(^|[^a-z0-9])${escapeRegex(word.toLowerCase())}($|[^a-z0-9])`).test(text)
}

// The trainee's skills that the JD (or the role title) names
export function skillsInJd(skills: string | null, jdText: string): string[] {
  const jd = jdText.toLowerCase()
  return splitSkills(skills).filter((skill) => mentions(jd, skill))
}

// Removes the name, emails, phones and links before any text leaves our server
export function anonymize(text: string | null, fullName: string): string {
  let clean = (text ?? '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link]')
    .replace(/\b(?:github|linkedin|gitlab|behance)\.com\/\S*/gi, '[link]')
    // A phone has 7 digits or more; a range of years like 2023-2024 stays
    .replace(/\+?\d[\d\s().-]{5,}\d/g, (match) =>
      match.replace(/\D/g, '').length >= 7 && !/^(19|20)\d\d\D+(19|20)\d\d$/.test(match)
        ? '[phone]'
        : match,
    )

  // The full name first, then each part of it (3 letters or more), as whole words
  const parts = [fullName, ...fullName.split(/\s+/)].filter((part) => part.length >= 3)

  for (const part of parts) {
    clean = clean.replace(new RegExp(`\\b${escapeRegex(part)}\\b`, 'gi'), '[name]')
  }

  return clean.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT)
}

// What ordering trainees before any score needs
export interface PickFacts {
  traineeId: number
  group: PriorityGroup
  skills: string | null
  attendanceRate: number | null
  averageGrade: number | null
}

const groupOrder: Record<PriorityGroup, number> = { A: 0, B: 1, C: 2 }

// Never sent first, then the most JD skills, then attendance, then grades
export function compareCandidates(a: PickFacts, b: PickFacts, jdText: string): number {
  return (
    groupOrder[a.group] - groupOrder[b.group] ||
    skillsInJd(b.skills, jdText).length - skillsInJd(a.skills, jdText).length ||
    (b.attendanceRate ?? -1) - (a.attendanceRate ?? -1) ||
    (b.averageGrade ?? -1) - (a.averageGrade ?? -1) ||
    a.traineeId - b.traineeId
  )
}

// The 20 the AI reads, in that order
export function pickCandidates(candidates: Candidate[], jdText: string): Candidate[] {
  return [...candidates].sort((a, b) => compareCandidates(a, b, jdText)).slice(0, MAX_CANDIDATES)
}

// T1, T2... in the order picked; the map turns them back into trainee ids
export function toAnonymousProfiles(candidates: Candidate[]): {
  profiles: AnonymousProfile[]
  idMap: Map<string, number>
} {
  const idMap = new Map<string, number>()

  const profiles = candidates.map((candidate, index) => {
    const id = `T${index + 1}`
    idMap.set(id, candidate.traineeId)

    return {
      id,
      track: candidate.trackName,
      status:
        candidate.enrollmentStatus === 'Graduated'
          ? ('Graduated' as const)
          : ('In training' as const),
      skills: splitSkills(candidate.skills),
      bio: anonymize(candidate.bio, candidate.fullName),
      cv: anonymize(candidate.cvText, candidate.fullName),
      attendanceRate: candidate.attendanceRate,
      averageGrade: candidate.averageGrade,
    }
  })

  return { profiles, idMap }
}

function listWords(words: string[]): string {
  return words.length <= 1
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`
}

// Used when the AI fails: 40, plus 15 for each of the trainee's skills the JD names, at most 100
export function rulesScore(candidate: Candidate, jdText: string): ScoredCandidate {
  const found = skillsInJd(candidate.skills, jdText)

  return {
    traineeId: candidate.traineeId,
    score: Math.min(100, 40 + 15 * found.length),
    reason: found.length
      ? `Rules only: ${listWords(found)} ${found.length === 1 ? 'is' : 'are'} in the JD.`
      : 'Rules only: none of the listed skills are in the JD.',
  }
}

export interface RankedRow {
  source: 'AI' | 'Lead'
  status: 'Suggested' | 'Removed' | 'Sent' | 'Accepted' | 'NotAccepted'
  group: PriorityGroup
  aiScore: number | null
  attendanceRate: number | null
  averageGrade: number | null
  createdAt: string
}

// 1 strong fit never sent, 2 strong fit sent before, 3 weaker fits, 4 waiting elsewhere,
// 5 added by the lead (they chose them on purpose, with no score), 6 removed
export function band(row: RankedRow): number {
  if (row.status === 'Removed') return 6
  if (row.source === 'Lead') return 5
  if (row.group === 'C') return 4
  if ((row.aiScore ?? 0) < STRONG_FIT) return 3
  return row.group === 'A' ? 1 : 2
}

// The order the lead sees. It is worked out on every read, so it follows the live data.
export function compareRows(a: RankedRow, b: RankedRow, minRate = MIN_ATTENDANCE): number {
  const lowAttendance = (row: RankedRow) =>
    row.attendanceRate !== null && row.attendanceRate < minRate ? 1 : 0

  return (
    band(a) - band(b) ||
    lowAttendance(a) - lowAttendance(b) ||
    (b.aiScore ?? -1) - (a.aiScore ?? -1) ||
    (b.attendanceRate ?? -1) - (a.attendanceRate ?? -1) ||
    (b.averageGrade ?? -1) - (a.averageGrade ?? -1) ||
    a.createdAt.localeCompare(b.createdAt)
  )
}

// The best (needed + 2) of the scored candidates, in the same order the lead will see
export function topSuggestions(
  scored: ScoredCandidate[],
  picked: Candidate[],
  developersNeeded: number,
  minRate = MIN_ATTENDANCE,
): ScoredCandidate[] {
  const facts = new Map(picked.map((candidate) => [candidate.traineeId, candidate]))
  const asRow = (item: ScoredCandidate): RankedRow => {
    const candidate = facts.get(item.traineeId)
    return {
      source: 'AI',
      status: 'Suggested',
      group: candidate?.group ?? 'A',
      aiScore: item.score,
      attendanceRate: candidate?.attendanceRate ?? null,
      averageGrade: candidate?.averageGrade ?? null,
      createdAt: '',
    }
  }

  return [...scored]
    .sort((a, b) => compareRows(asRow(a), asRow(b), minRate) || a.traineeId - b.traineeId)
    .slice(0, developersNeeded + EXTRA_SUGGESTIONS)
}

// The same trainees, in any order: what the lead confirmed against what is Suggested now
export function sameIds(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false
  const left = [...a].sort((x, y) => x - y)
  const right = [...b].sort((x, y) => x - y)
  return left.every((id, index) => id === right[index])
}

// SCRUM-102: the filters of the "All trainees" panel, on one trainee
export interface AddableFilters {
  search?: string
  cohortId?: number
  skill?: string
  minAttendance?: number
  neverSent?: boolean
}

export interface FilterFacts {
  fullName: string
  cohortId: number
  skills: string | null
  attendanceRate: number | null
  group: PriorityGroup
}

// Text is matched as typed, any case, anywhere in the name or the skills (% and _ are just text)
export function passesFilters(trainee: FilterFacts, filters: AddableFilters): boolean {
  const has = (text: string | null, part: string) =>
    (text ?? '').toLowerCase().includes(part.toLowerCase())

  if (
    filters.search &&
    !has(trainee.fullName, filters.search) &&
    !has(trainee.skills, filters.search)
  ) {
    return false
  }
  if (filters.cohortId !== undefined && trainee.cohortId !== filters.cohortId) return false
  if (filters.skill && !has(trainee.skills, filters.skill)) return false
  if (filters.minAttendance !== undefined) {
    // No days yet means we can't say they reach the minimum
    if (trainee.attendanceRate === null || trainee.attendanceRate < filters.minAttendance)
      return false
  }
  if (filters.neverSent && trainee.group !== 'A') return false
  return true
}

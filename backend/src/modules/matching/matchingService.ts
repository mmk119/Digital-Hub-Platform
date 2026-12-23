// Matching module service: runs AI matching, reads the ranked list, and lets the lead edit it
// (SCRUM-35). It never uses req or res. The AI scores the fit; the rules in matchingRules decide
// who goes first, and the lead has the final say.

import { parseId, parseInput } from '../../common/schemas'
import { readMinRate } from '../../db/attendanceRate'
import { withTransaction } from '../../db/transaction'
import { HttpError } from '../../errors/HttpError'
import type { AuthUser } from '../../middleware/auth'
import { redactSensitiveData } from '../../utils/errorLogger'
import { matchingAi } from './matchingAi'
import {
  matchingRepository,
  type AddableRow,
  type HiringStatus,
  type MatchingRequest,
  type MatchRow,
  type TraineeProfileRow,
} from './matchingRepository'
import {
  compareCandidates,
  compareRows,
  passesFilters,
  type AddableFilters,
  sameIds,
  pickCandidates,
  skillsInJd,
  splitSkills,
  rulesScore,
  toAnonymousProfiles,
  topSuggestions,
  type ScoredCandidate,
} from './matchingRules'
import {
  addableQuerySchema,
  addMatchSchema,
  matchStatusSchema,
  sendListSchema,
} from './matchingSchema'

const NOT_FOUND = 'Hiring request not found.'
const MATCH_NOT_FOUND = 'Match not found.'
// The send dialog showed another list than the one Suggested now
export const LIST_CHANGED = 'The list changed since you opened it. Check the names and send again.'
// Matching runs, and the list can change, only while the request is Open or Matching
const CAN_RUN: HiringStatus[] = ['Open', 'Matching']
// A CV saved by the upload: cvs/<random name>.pdf, the same check as the trainees module
const CV_PATH = /^cvs\/[^/\\]+\.pdf$/i
// The add box shows at most this many trainees unless a limit is asked; the lead types more to
// narrow it
export const ADDABLE_LIMIT = 20
export const FALLBACK_MESSAGE = "The AI didn't answer, so this list uses the matching rules only."
export const NOBODY_MESSAGE =
  'Nobody can be matched right now: every trainee already had an internship or is on this list.'

export interface MatchingRequestSummary extends Omit<MatchingRequest, 'createdAt'> {
  // Streams the JD file for staff (Abdalaziz's route); null when the file is missing is handled there
  jdUrl: string
}

// What the page gets for each trainee: their skills, and which of them the JD names
export type MatchView = Omit<MatchRow, 'skillsText'> & { skills: string[]; jdSkills: string[] }

export interface MatchingList {
  request: MatchingRequestSummary
  // min_attendance_rate in Settings: under it, a trainee ranks lower and the card says so
  minRate: number
  // In the order the lead sees: worked out on every read, so it follows the live data
  matches: MatchView[]
}

// A trainee the lead can add, with their skills and the ones this JD names
export type AddableTrainee = Omit<AddableRow, 'skillsText'> & {
  skills: string[]
  jdSkills: string[]
}

// A cohort choice for the panel's filter, with how many of its trainees can be added
export interface AddableCohort {
  cohortId: number
  cohortNumber: number | null
  trackName: string | null
  trainees: number
}

export interface AddableList {
  trainees: AddableTrainee[]
  // How many match the filters in all, so the page can say "20 of 31"
  total: number
  // How many can be added at all, before any filter
  matchable: number
  // The cohorts those come from, newest first
  cohorts: AddableCohort[]
  // min_attendance_rate in Settings, for the attendance filter and the low flags
  minRate: number
}

export type TraineeProfile = Omit<TraineeProfileRow, 'skillsText' | 'hasCvFile'> & {
  skills: string[]
  jdSkills: string[]
  // The PDF through the matching route, or null when only the text or nothing was saved
  cvUrl: string | null
}

// The list after sending, and how many trainees went to the company
export interface SentList extends MatchingList {
  sent: number
}

export interface MatchingRun extends MatchingList {
  run: {
    usedAi: boolean
    // How many the AI scored, and how many were saved (the trainees needed plus 2)
    candidates: number
    suggested: number
    message: string | null
  }
}

function summary(request: MatchingRequest): MatchingRequestSummary {
  const { createdAt: _createdAt, ...rest } = request
  return { ...rest, jdUrl: `/api/hiring-requests/${request.hiringRequestId}/jd` }
}

async function findRequestOr404(requestId: number): Promise<MatchingRequest> {
  const request = await matchingRepository.findRequest(requestId)

  if (!request) {
    throw new HttpError(404, NOT_FOUND)
  }

  return request
}

async function list(request: MatchingRequest): Promise<MatchingList> {
  const [matches, minRate] = await Promise.all([
    matchingRepository.findMatches(request.hiringRequestId),
    readMinRate(),
  ])
  const jd = request.jdText ?? ''
  return {
    request: summary(request),
    // The center's minimum, so the cards and the ranking use the same number
    minRate,
    matches: [...matches]
      .sort((a, b) => compareRows(a, b, minRate))
      .map(({ skillsText, ...row }) => ({
        ...row,
        skills: splitSkills(skillsText),
        jdSkills: skillsInJd(skillsText, jd),
      })),
  }
}

// "Bilal Odeh", "Bilal Odeh and Lina Haddad", "A, B and C"
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

// The list can only change while the request is Open or Matching
function assertEditable(status: HiringStatus): void {
  if (status === 'Sent') {
    throw new HttpError(409, "This list was already sent, so it can't change.")
  }
  if (!CAN_RUN.includes(status)) {
    throw new HttpError(409, `This request is ${status.toLowerCase()}, so its list can't change.`)
  }
}

// Logged on the server only: the reason, without the key or anything secret
function logAiFailure(requestId: number, error: unknown): void {
  const reason = error instanceof Error ? error.message : String(error)
  console.warn(
    `AI matching for hiring request ${requestId} used the rules only: ${redactSensitiveData(reason)}`,
  )
}

export const matchingService = {
  async getMatches(id: unknown): Promise<MatchingList> {
    return list(await findRequestOr404(parseId(id, 'Hiring request id')))
  },

  async runMatching(id: unknown, user: AuthUser): Promise<MatchingRun> {
    const requestId = parseId(id, 'Hiring request id')
    const request = await findRequestOr404(requestId)

    if (!CAN_RUN.includes(request.status)) {
      throw new HttpError(409, 'AI matching only runs for an Open or Matching request.')
    }

    // The role title counts too: a JD read from a scan can be empty
    const jdForRules = `${request.roleTitle}. ${request.jdText ?? ''}`
    const picked = pickCandidates(await matchingRepository.findCandidates(requestId), jdForRules)

    let scored: ScoredCandidate[] = []
    let usedAi = false
    let message: string | null = picked.length ? null : NOBODY_MESSAGE

    if (picked.length) {
      const { profiles, idMap } = toAnonymousProfiles(picked)

      try {
        const answer = await matchingAi.scoreProfiles(
          {
            roleTitle: request.roleTitle,
            companyField: request.companyField,
            jdText: request.jdText ?? '',
          },
          profiles,
        )
        scored = answer.map((item) => ({
          traineeId: idMap.get(item.id)!,
          score: item.score,
          reason: item.reason.trim(),
        }))
        usedAi = true
      } catch (error) {
        logAiFailure(requestId, error)
        scored = picked.map((candidate) => rulesScore(candidate, jdForRules))
        message = FALLBACK_MESSAGE
      }
    }

    // The AI reads up to 20; only the best (needed + 2) are saved
    const suggestions = topSuggestions(
      scored,
      picked,
      request.developersNeeded,
      await readMinRate(),
    )

    // The AI call happens before this, so the request is only locked for the quick writes
    await withTransaction(async (client) => {
      const status = await matchingRepository.lockRequestStatus(requestId, client)

      if (status === null) {
        throw new HttpError(404, NOT_FOUND)
      }

      if (!CAN_RUN.includes(status)) {
        throw new HttpError(409, 'This request changed while matching ran. Open it again.')
      }

      await matchingRepository.replaceSuggestions(requestId, suggestions, user.id, client)
    })

    const updated = await list(await findRequestOr404(requestId))
    return {
      ...updated,
      run: { usedAi, candidates: picked.length, suggested: suggestions.length, message },
    }
  },
  // Take a trainee off the list (Removed), or put them back (Suggested)
  async changeStatus(id: unknown, body: unknown): Promise<MatchingList> {
    const matchId = parseId(id, 'Match id')
    const { status } = parseInput(matchStatusSchema, body)

    const requestId = await matchingRepository.findMatchRequestId(matchId)
    if (requestId === null) {
      throw new HttpError(404, MATCH_NOT_FOUND)
    }

    // The request first, then the match: the same order as a run, so the two never deadlock
    await withTransaction(async (client) => {
      const requestStatus = await matchingRepository.lockRequestStatus(requestId, client)
      const match = await matchingRepository.lockMatch(matchId, client)

      if (requestStatus === null || match === null || match.requestId !== requestId) {
        throw new HttpError(404, MATCH_NOT_FOUND)
      }

      assertEditable(requestStatus)

      if (match.status !== 'Suggested' && match.status !== 'Removed') {
        throw new HttpError(
          409,
          'This trainee was already sent to the company, so they stay on the list.',
        )
      }

      // Asking twice (a double click) changes nothing and still answers with the list
      if (match.status !== status) {
        await matchingRepository.setMatchStatus(matchId, status, client)
      }
    })

    return list(await findRequestOr404(requestId))
  },

  // Add a trainee the AI missed. They join the list as "Added by lead", with no score.
  async addTrainee(id: unknown, body: unknown, user: AuthUser): Promise<MatchingList> {
    const requestId = parseId(id, 'Hiring request id')
    const { traineeId } = parseInput(addMatchSchema, body)

    await withTransaction(async (client) => {
      const status = await matchingRepository.lockRequestStatus(requestId, client)
      if (status === null) {
        throw new HttpError(404, NOT_FOUND)
      }
      assertEditable(status)

      const trainee = await matchingRepository.findTraineeState(traineeId, client)
      if (!trainee || trainee.role !== 'Trainee' || !trainee.isActive) {
        throw new HttpError(404, 'Trainee not found.')
      }
      if (trainee.enrollmentStatus !== 'InTraining' && trainee.enrollmentStatus !== 'Graduated') {
        throw new HttpError(400, 'Only trainees in training or graduated can be matched.')
      }
      if (trainee.hadPlacement) {
        throw new HttpError(
          400,
          "This trainee already had an internship, so they can't be matched.",
        )
      }

      const added = await matchingRepository.insertLeadMatch(requestId, traineeId, user.id, client)
      if (added === null) {
        const current = await matchingRepository.findStatusOnRequest(requestId, traineeId, client)
        throw new HttpError(
          409,
          current === 'Removed'
            ? 'This trainee is under Removed. Put them back from there.'
            : 'This trainee is already on the list.',
        )
      }

      await matchingRepository.markMatching(requestId, client)
    })

    return list(await findRequestOr404(requestId))
  },

  // Who the lead can add: matchable and not on this request, filtered (SCRUM-102) and ranked like
  // the AI picks them
  async findAddable(id: unknown, query: unknown): Promise<AddableList> {
    const request = await findRequestOr404(parseId(id, 'Hiring request id'))
    const input = parseInput(addableQuerySchema, query)
    const filters: AddableFilters = {
      // A blank text filter is no filter
      search: input.search || undefined,
      cohortId: input.cohortId,
      skill: input.skill || undefined,
      minAttendance: input.minAttendance,
      neverSent: input.neverSent === 'true',
    }
    const [rows, minRate] = await Promise.all([
      matchingRepository.findAddable(request.hiringRequestId),
      readMinRate(),
    ])

    // Ranked with the role title too, like a run; the marked skills follow the JD, like the cards
    const jdForRules = `${request.roleTitle}. ${request.jdText ?? ''}`
    const matching = rows
      .map((row) => ({ ...row, skills: row.skillsText }))
      .filter((row) => passesFilters(row, filters))
      .sort((a, b) => compareCandidates(a, b, jdForRules))

    const cohorts = new Map<number, AddableCohort>()
    for (const row of rows) {
      const cohort = cohorts.get(row.cohortId) ?? {
        cohortId: row.cohortId,
        cohortNumber: row.cohortNumber,
        trackName: row.trackName,
        trainees: 0,
      }
      cohort.trainees += 1
      cohorts.set(row.cohortId, cohort)
    }

    return {
      total: matching.length,
      matchable: rows.length,
      minRate,
      cohorts: [...cohorts.values()].sort((a, b) => (b.cohortNumber ?? 0) - (a.cohortNumber ?? 0)),
      trainees: matching
        .slice(0, input.limit ?? ADDABLE_LIMIT)
        .map(({ skillsText, skills: _skills, ...row }) => ({
          ...row,
          skills: splitSkills(skillsText),
          jdSkills: skillsInJd(skillsText, request.jdText ?? ''),
        })),
    }
  },

  // The CV panel: one trainee's profile and CV text, with the skills this JD names
  async getProfile(id: unknown, traineeIdValue: unknown): Promise<TraineeProfile> {
    const request = await findRequestOr404(parseId(id, 'Hiring request id'))
    const traineeId = parseId(traineeIdValue, 'Trainee id')
    const profile = await matchingRepository.findProfile(traineeId)

    if (!profile) {
      throw new HttpError(404, 'Trainee not found.')
    }

    const { skillsText, hasCvFile, ...rest } = profile
    return {
      ...rest,
      skills: splitSkills(skillsText),
      jdSkills: skillsInJd(skillsText, request.jdText ?? ''),
      // Not Jeneen's /api/trainees/:id/cv: it only serves a trainer the trainees of their own
      // cohorts, and the lead matches graduated trainees of other cohorts too
      cvUrl: hasCvFile
        ? `/api/hiring-requests/${request.hiringRequestId}/trainees/${traineeId}/cv`
        : null,
    }
  },

  // Where the CV PDF is stored, and a clear file name for it. The lead can open the CV of any
  // trainee they can match, whatever cohort the trainee was in.
  async cvFile(id: unknown, traineeIdValue: unknown): Promise<{ path: string; fileName: string }> {
    await findRequestOr404(parseId(id, 'Hiring request id'))
    const traineeId = parseId(traineeIdValue, 'Trainee id')
    const found = await matchingRepository.findCvFile(traineeId)

    if (!found) {
      throw new HttpError(404, 'Trainee not found.')
    }
    // Only a file saved by the CV upload, never a path that leaves the cvs folder
    if (!found.path || !CV_PATH.test(found.path)) {
      throw new HttpError(404, 'CV not found.')
    }

    return { path: found.path, fileName: `${found.fullName} CV.pdf` }
  },

  // SCRUM-36: send the list the lead confirmed to the employment officer. In one transaction every
  // Suggested trainee becomes Sent and the request becomes Sent, so the officer gets the whole list
  // or nothing, and only the list the lead saw in the dialog.
  async sendList(id: unknown, body: unknown): Promise<SentList> {
    const requestId = parseId(id, 'Hiring request id')
    const { traineeIds } = parseInput(sendListSchema, body)
    let sent = 0

    await withTransaction(async (client) => {
      // The request first: every change to its list locks it too, so the list can't change now,
      // and two clicks or two leads can't send it twice
      const status = await matchingRepository.lockRequestStatus(requestId, client)
      if (status === null) {
        throw new HttpError(404, NOT_FOUND)
      }
      if (status === 'Sent') {
        throw new HttpError(409, 'This list was already sent.')
      }
      if (!CAN_RUN.includes(status)) {
        throw new HttpError(
          409,
          `This request is ${status.toLowerCase()}, so its list can't be sent.`,
        )
      }

      // Then the trainees and their enrollments, so a placement, a closed account or a drop
      // waits until this send is done, and the check below stays true until we commit
      const current = await matchingRepository.lockSuggestedTrainees(requestId, client)
      // Someone added, removed or swapped a trainee after the dialog opened. The dialog always
      // confirms at least one, so nobody Suggested now means the list changed too (409, not 400):
      // the page then loads the list again instead of keeping old names
      if (!sameIds(current, traineeIds)) {
        throw new HttpError(409, LIST_CHANGED)
      }
      await matchingRepository.lockEnrollments(current, client)

      const stale = await matchingRepository.findStaleSuggestions(requestId, client)
      if (stale.length > 0) {
        throw new HttpError(
          409,
          `${joinNames(stale)} can't be matched any more: they got an internship or left the ` +
            'program. Remove them before sending.',
        )
      }

      sent = await matchingRepository.sendSuggestions(requestId, client)
      await matchingRepository.markSent(requestId, client)
    })

    return { ...(await list(await findRequestOr404(requestId))), sent }
  },
}

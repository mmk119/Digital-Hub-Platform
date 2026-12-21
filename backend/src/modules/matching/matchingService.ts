// Matching module service: runs AI matching and reads the ranked list. It never uses req or res.
// The AI scores the fit; the rules in matchingRules decide who goes first.

import { parseId } from '../../common/schemas'
import { withTransaction } from '../../db/transaction'
import { HttpError } from '../../errors/HttpError'
import type { AuthUser } from '../../middleware/auth'
import { redactSensitiveData } from '../../utils/errorLogger'
import { matchingAi } from './matchingAi'
import {
  matchingRepository,
  type HiringStatus,
  type MatchingRequest,
  type MatchRow,
} from './matchingRepository'
import {
  compareRows,
  pickCandidates,
  skillsInJd,
  splitSkills,
  rulesScore,
  toAnonymousProfiles,
  topSuggestions,
  type ScoredCandidate,
} from './matchingRules'

const NOT_FOUND = 'Hiring request not found.'
const CAN_RUN: HiringStatus[] = ['Open', 'Matching']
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
  // In the order the lead sees: worked out on every read, so it follows the live data
  matches: MatchView[]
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
  const matches = await matchingRepository.findMatches(request.hiringRequestId)
  const jd = request.jdText ?? ''
  return {
    request: summary(request),
    matches: [...matches].sort(compareRows).map(({ skillsText, ...row }) => ({
      ...row,
      skills: splitSkills(skillsText),
      jdSkills: skillsInJd(skillsText, jd),
    })),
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
    const suggestions = topSuggestions(scored, picked, request.developersNeeded)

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
}

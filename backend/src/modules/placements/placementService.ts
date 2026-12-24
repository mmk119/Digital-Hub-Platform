import { parseId, parseInput } from '../../common/schemas'
import { HttpError } from '../../errors/HttpError'
import {
  matchAnswerBodySchema,
  placementOutcomeBodySchema,
  placementOverviewQuerySchema,
} from './placementSchema'
import * as placementRepository from './placementRepository'
import { withTransaction } from '../../db/transaction'
import { writeAudit } from '../../db/audit'

// Add a count to each board column.
function createPlacementGroup<T>(items: T[]) {
  return {
    count: items.length,
    items,
  }
}

// Return the three placement categories with their counts.
export async function getPlacementOverview(query: unknown) {
  const filters = parseInput(placementOverviewQuerySchema, query)

  const overview = await placementRepository.findPlacementOverview(filters)

  return {
    notMatched: createPlacementGroup(overview.notMatched),
    matched: createPlacementGroup(overview.matched),
    working: createPlacementGroup(overview.working),
  }
}

// The end date cannot be before the placement start date.
export function validatePlacementEndDate(startDate: string, endDate: string | null): void {
  if (endDate !== null && endDate < startDate) {
    throw new HttpError(400, 'Validation failed.', [
      {
        field: 'endDate',
        message: 'The end date must be on or after the start date.',
      },
    ])
  }
}

export async function updatePlacementOutcome(rawId: unknown, input: unknown, userId: number) {
  const id = parseId(rawId)
  const body = parseInput(placementOutcomeBodySchema, input)

  return withTransaction(async (client) => {
    const traineeId = await placementRepository.lockPlacementTrainee(id, client)

    if (traineeId === null) {
      throw new HttpError(404, 'Placement not found.')
    }

    const placement = await placementRepository.findPlacementById(id, client)

    if (!placement) {
      throw new HttpError(404, 'Placement not found.')
    }

    const endDate = body.endDate ?? null

    validatePlacementEndDate(placement.startDate, endDate)

    const isActive = body.outcome === 'InInternship' || body.outcome === 'Kept'

    if (isActive && (await placementRepository.hasOtherActivePlacement(traineeId, id, client))) {
      throw new HttpError(409, 'This trainee already has an active placement.')
    }

    const updated = await placementRepository.updatePlacementOutcome(
      id,
      body.outcome,
      endDate,
      client,
    )

    if (!updated) {
      throw new HttpError(404, 'Placement not found.')
    }

    if (placement.outcome !== updated.outcome || placement.endDate !== updated.endDate) {
      await writeAudit(
        {
          userId,
          action: 'placement.outcome',
          entity: 'Placements',
          entityId: id,
          details: {
            previousOutcome: placement.outcome,
            outcome: updated.outcome,
            previousEndDate: placement.endDate,
            endDate: updated.endDate,
          },
        },
        client,
      )
    }
    return updated
  })
}
export async function getSentMatches(rawId: unknown) {
  const id = parseId(rawId)
  if (!(await placementRepository.hiringRequestExists(id))) {
    throw new HttpError(404, 'Hiring request not found.')
  }
  return placementRepository.findSentMatches(id)
}

export async function answerMatch(rawId: unknown, input: unknown, userId: number) {
  const id = parseId(rawId)
  const body = parseInput(matchAnswerBodySchema, input)

  return withTransaction(async (client) => {
    const target = await placementRepository.findAnswerTarget(id, client)
    if (!target) throw new HttpError(404, 'Match not found.')

    const requestStatus = await placementRepository.lockAnswerRequest(
      target.hiringRequestId,
      client,
    )
    if (!requestStatus) throw new HttpError(404, 'Hiring request not found.')

    await placementRepository.lockAnswerTrainee(target.traineeId, client)
    const match = await placementRepository.lockAnswerMatch(id, client)
    if (!match) throw new HttpError(404, 'Match not found.')
    if (match.status !== 'Sent') {
      throw new HttpError(409, 'This trainee was already answered.')
    }

    if (body.answer === 'Accepted') {
      if (await placementRepository.hasOtherActivePlacement(target.traineeId, null, client)) {
        throw new HttpError(409, 'This trainee already has an active placement.')
      }
      // BRD v2: a finished placement also uses the trainee's one internship chance.
      if (await placementRepository.hasPlacementHistory(target.traineeId, client)) {
        throw new HttpError(409, 'This trainee has already had a placement.')
      }
    }

    await placementRepository.recordMatchAnswer(id, body.answer, client)
    if (body.answer === 'Accepted' && body.startDate) {
      await placementRepository.createAcceptedPlacement(id, body.startDate, client)
    }
    await placementRepository.closeAnsweredRequest(target.hiringRequestId, client)
    const answered = await placementRepository.findAnsweredMatch(id, client)
    await writeAudit(
      {
        userId,
        action: 'match.answer',
        entity: 'Matches',
        entityId: id,
        details: {
          hiringRequestId: target.hiringRequestId,
          traineeId: target.traineeId,
          answer: answered.status,
          placementId: answered.placementId,
          startDate: answered.startDate,
        },
      },
      client,
    )
    return answered
  })
}

export async function getTraineeHome(userId: number) {
  const home = await placementRepository.findTraineeHome(userId)
  if (!home) throw new HttpError(404, 'Trainee not found.')
  return home
}

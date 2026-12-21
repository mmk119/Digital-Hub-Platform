import { parseId, parseInput } from '../../common/schemas'
import { HttpError } from '../../errors/HttpError'
import { placementOutcomeBodySchema, placementOverviewQuerySchema } from './placementSchema'
import * as placementRepository from './placementRepository'
import { withTransaction } from '../../db/transaction'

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

export async function updatePlacementOutcome(rawId: unknown, input: unknown) {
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

    return updated
  })
}

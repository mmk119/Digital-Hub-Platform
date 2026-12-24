import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseInput } from '../src/common/schemas'
import { HttpError } from '../src/errors/HttpError'
import {
  matchAnswerBodySchema,
  placementOutcomeBodySchema,
  placementOverviewQuerySchema,
} from '../src/modules/placements/placementSchema'
import type { PlacementOutcome } from '../src/modules/placements/placementSchema'
import { validatePlacementEndDate } from '../src/modules/placements/placementService'

// Placement overview query validation.

test('Accepts an empty placement overview query', () => {
  assert.deepEqual(parseInput(placementOverviewQuerySchema, {}), {})
})

test('Accepts a cohort filter', () => {
  assert.deepEqual(
    parseInput(placementOverviewQuerySchema, {
      cohortId: '3',
    }),
    { cohortId: 3 },
  )
})

test('Accepts a track filter', () => {
  assert.deepEqual(
    parseInput(placementOverviewQuerySchema, {
      trackId: '1',
    }),
    { trackId: 1 },
  )
})

test('Accepts combined cohort and track filters', () => {
  assert.deepEqual(
    parseInput(placementOverviewQuerySchema, {
      cohortId: '3',
      trackId: '1',
    }),
    {
      cohortId: 3,
      trackId: 1,
    },
  )
})

test('Accepts minimum and maximum valid filter IDs', () => {
  assert.deepEqual(
    parseInput(placementOverviewQuerySchema, {
      cohortId: '1',
      trackId: '2147483647',
    }),
    {
      cohortId: 1,
      trackId: 2147483647,
    },
  )
})

test('Rejects invalid cohort IDs', () => {
  for (const cohortId of ['abc', '0', '-1', '1.5', '2147483648', '']) {
    assert.throws(
      () =>
        parseInput(placementOverviewQuerySchema, {
          cohortId,
        }),
      HttpError,
    )
  }
})

test('Rejects invalid track IDs', () => {
  for (const trackId of ['abc', '0', '-1', '1.5', '2147483648', '']) {
    assert.throws(
      () =>
        parseInput(placementOverviewQuerySchema, {
          trackId,
        }),
      HttpError,
    )
  }
})

test('Rejects non-string filter IDs', () => {
  assert.throws(
    () =>
      parseInput(placementOverviewQuerySchema, {
        cohortId: 3,
        trackId: 1,
      }),
    HttpError,
  )
})

test('Rejects repeated filter values', () => {
  assert.throws(
    () =>
      parseInput(placementOverviewQuerySchema, {
        cohortId: ['1', '2'],
      }),
    HttpError,
  )
})

test('Rejects unknown placement overview filters', () => {
  assert.throws(
    () =>
      parseInput(placementOverviewQuerySchema, {
        status: 'Kept',
      }),
    HttpError,
  )
})

// Placement outcome body validation.

const outcomes: PlacementOutcome[] = ['InInternship', 'Kept', 'NotKept', 'Left']

test('Accepts all supported placement outcomes with a valid end date', () => {
  for (const outcome of outcomes) {
    const body = {
      outcome,
      endDate: '2026-12-20',
    }

    assert.deepEqual(parseInput(placementOutcomeBodySchema, body), body)
  }
})

test('Accepts InInternship without an end date', () => {
  assert.deepEqual(
    parseInput(placementOutcomeBodySchema, {
      outcome: 'InInternship',
    }),
    {
      outcome: 'InInternship',
    },
  )
})

test('Accepts Kept without an end date', () => {
  assert.deepEqual(
    parseInput(placementOutcomeBodySchema, {
      outcome: 'Kept',
    }),
    {
      outcome: 'Kept',
    },
  )
})

test('Accepts a null end date for optional-date outcomes', () => {
  for (const outcome of ['InInternship', 'Kept']) {
    assert.deepEqual(
      parseInput(placementOutcomeBodySchema, {
        outcome,
        endDate: null,
      }),
      {
        outcome,
        endDate: null,
      },
    )
  }
})

test('Rejects Left without an end date', () => {
  assert.throws(
    () =>
      parseInput(placementOutcomeBodySchema, {
        outcome: 'Left',
      }),
    HttpError,
  )
})

test('Rejects NotKept without an end date', () => {
  assert.throws(
    () =>
      parseInput(placementOutcomeBodySchema, {
        outcome: 'NotKept',
      }),
    HttpError,
  )
})

test('Rejects null end dates for Left and NotKept', () => {
  for (const outcome of ['Left', 'NotKept']) {
    assert.throws(
      () =>
        parseInput(placementOutcomeBodySchema, {
          outcome,
          endDate: null,
        }),
      HttpError,
    )
  }
})

test('Rejects unsupported placement outcomes', () => {
  for (const outcome of ['Pending', 'Accepted', 'kept', '']) {
    assert.throws(
      () =>
        parseInput(placementOutcomeBodySchema, {
          outcome,
          endDate: '2026-12-20',
        }),
      HttpError,
    )
  }
})

test('Rejects a missing placement outcome', () => {
  assert.throws(
    () =>
      parseInput(placementOutcomeBodySchema, {
        endDate: '2026-12-20',
      }),
    HttpError,
  )
})

test('Rejects invalid placement end dates', () => {
  for (const endDate of ['2026-02-30', '20-12-2026', '2026-13-01', 'invalid-date', '']) {
    assert.throws(
      () =>
        parseInput(placementOutcomeBodySchema, {
          outcome: 'Kept',
          endDate,
        }),
      HttpError,
    )
  }
})

test('Rejects unknown placement outcome body fields', () => {
  for (const field of ['startDate', 'matchId', 'traineeId', 'updatedAt']) {
    assert.throws(
      () =>
        parseInput(placementOutcomeBodySchema, {
          outcome: 'Kept',
          [field]: 'client-controlled value',
        }),
      HttpError,
    )
  }
})

test('Returns an endDate field error when a required date is missing', () => {
  assert.throws(
    () =>
      parseInput(placementOutcomeBodySchema, {
        outcome: 'Left',
      }),
    (error: unknown) => {
      assert.ok(error instanceof HttpError)
      assert.equal(error.status, 400)
      assert.ok(error.details?.some((detail) => detail.field === 'endDate'))

      return true
    },
  )
})

// Placement service date rules.

const startDate = '2026-06-15'

test('Allows an end date after the placement start date', () => {
  assert.doesNotThrow(() => validatePlacementEndDate(startDate, '2026-12-20'))
})

test('Allows an end date equal to the placement start date', () => {
  assert.doesNotThrow(() => validatePlacementEndDate(startDate, startDate))
})

test('Allows a null placement end date', () => {
  assert.doesNotThrow(() => validatePlacementEndDate(startDate, null))
})

test('Rejects an end date before the placement start date', () => {
  assert.throws(
    () => validatePlacementEndDate(startDate, '2026-06-14'),
    (error: unknown) => {
      assert.ok(error instanceof HttpError)
      assert.equal(error.status, 400)
      assert.equal(error.message, 'Validation failed.')

      assert.deepEqual(error.details, [
        {
          field: 'endDate',
          message: 'The end date must be on or after the start date.',
        },
      ])

      return true
    },
  )
})
test('Accepts a company answer with a valid start date', () => {
  const body = { answer: 'Accepted', startDate: '2026-12-24' }
  assert.deepEqual(parseInput(matchAnswerBodySchema, body), body)
})

test('Allows NotAccepted without a start date', () => {
  assert.deepEqual(parseInput(matchAnswerBodySchema, { answer: 'NotAccepted' }), {
    answer: 'NotAccepted',
  })
})

test('Rejects invalid company answers and missing acceptance dates', () => {
  for (const body of [
    { answer: 'Accepted' },
    { answer: 'Accepted', startDate: null },
    { answer: 'Accepted', startDate: '2026-02-30' },
    { answer: 'Suggested' },
    { answer: 'NotAccepted', traineeId: 1 },
  ]) {
    assert.throws(() => parseInput(matchAnswerBodySchema, body), HttpError)
  }
})

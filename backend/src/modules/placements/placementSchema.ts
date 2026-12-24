import { z } from 'zod'
import { dateSchema } from '../../common/schemas'

// Valid outcomes from the placement_outcome database enum.
export const placementOutcomeSchema = z.enum(['InInternship', 'Kept', 'NotKept', 'Left'])

// Query parameters arrive as strings.
const positiveIntegerSchema = z
  .string()
  .regex(/^\d+$/, 'Enter a positive integer.')
  .transform(Number)
  .pipe(
    z
      .number()
      .int()
      .min(1, 'The value must be at least 1.')
      .max(2147483647, 'The value is out of range.'),
  )

// GET /api/placements/overview
// trackId refers to the cohort's own track, not its taught subjects.
export const placementOverviewQuerySchema = z.strictObject({
  cohortId: positiveIntegerSchema.optional(),
  trackId: positiveIntegerSchema.optional(),
})

// PUT /api/placements/:id
export const placementOutcomeBodySchema = z
  .strictObject({
    outcome: placementOutcomeSchema,
    endDate: dateSchema.nullable().optional(),
  })
  .refine(
    (input) => (input.outcome !== 'Left' && input.outcome !== 'NotKept') || input.endDate != null,
    {
      path: ['endDate'],
      message: 'An end date is required for this outcome.',
    },
  )

export type PlacementOutcome = z.infer<typeof placementOutcomeSchema>
export type PlacementOverviewQuery = z.infer<typeof placementOverviewQuerySchema>
export type PlacementOutcomeBody = z.infer<typeof placementOutcomeBodySchema>
// PATCH /api/matches/:id/answer
export const matchAnswerBodySchema = z
  .strictObject({
    answer: z.enum(['Accepted', 'NotAccepted']),
    startDate: dateSchema.nullable().optional(),
  })
  .refine((body) => body.answer !== 'Accepted' || body.startDate != null, {
    path: ['startDate'],
    message: 'Enter the start date.',
  })

export type MatchAnswerBody = z.infer<typeof matchAnswerBodySchema>

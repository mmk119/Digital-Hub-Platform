// Matching module: checks what the lead sends when editing the list (SCRUM-35).
import { z } from 'zod'

// PATCH /api/matches/:id: take a trainee off the list, or put them back
export const matchStatusSchema = z.strictObject({
  status: z.enum(['Removed', 'Suggested'], 'Status must be Removed or Suggested.'),
})

// POST /api/hiring-requests/:id/matches: add a trainee the AI missed
export const addMatchSchema = z.strictObject({
  traineeId: z
    .number('Choose a trainee to add.')
    .int('Choose a trainee to add.')
    .min(1, 'Choose a trainee to add.')
    .max(2147483647, 'Choose a trainee to add.'),
})

// GET /api/hiring-requests/:id/trainees?search=: who the lead can add, by name or skill
export const addableQuerySchema = z.strictObject({
  search: z.string().trim().max(100, 'Use at most 100 characters.').optional(),
})

// POST /api/hiring-requests/:id/matching/send: the trainees the lead saw and confirmed in the
// dialog. The server sends only if they are exactly the Suggested trainees at that moment.
const traineeId = z
  .number('Each trainee must be a whole number id.')
  .int('Each trainee must be a whole number id.')
  .min(1, 'Each trainee must be a whole number id.')
  .max(2147483647, 'Each trainee must be a whole number id.')

export const sendListSchema = z.strictObject({
  traineeIds: z
    .array(traineeId, 'Send the list of trainees you confirmed.')
    .min(1, 'Choose at least one trainee to send.')
    // No upper limit: the BRD has none on matches per request. The 50 kb body limit of the app
    // already refuses a huge payload (413) before it gets here.
    .refine((ids) => new Set(ids).size === ids.length, 'Each trainee can be on the list once.'),
})

export type MatchStatusInput = z.infer<typeof matchStatusSchema>
export type AddMatchInput = z.infer<typeof addMatchSchema>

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

export type MatchStatusInput = z.infer<typeof matchStatusSchema>
export type AddMatchInput = z.infer<typeof addMatchSchema>

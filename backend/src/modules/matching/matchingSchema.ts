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

// A whole number from the query string, between min and max
const wholeNumber = (min: number, max: number, message: string) =>
  z
    .string(message)
    .regex(/^\d{1,10}$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message)

// GET /api/hiring-requests/:id/trainees: who the lead can add (SCRUM-35), with the filters of the
// "All trainees" panel (SCRUM-102). Every filter is optional; a blank one means no filter.
export const addableQuerySchema = z.strictObject({
  // Part of a name or a skill
  search: z.string('Use text.').trim().max(100, 'Use at most 100 characters.').optional(),
  cohortId: wholeNumber(1, 2147483647, 'Choose a cohort from the list.').optional(),
  // Part of a skill, ex: react
  skill: z.string('Use text.').trim().max(50, 'Use at most 50 characters.').optional(),
  // Only trainees with at least this attendance rate (those with no days yet are left out). It can
  // have decimals, so a minimum like 80.5 in Settings is used as it is
  minAttendance: z
    .string('Use a number from 0 to 100.')
    .regex(/^\d{1,3}(\.\d{1,4})?$/, 'Use a number from 0 to 100.')
    .transform(Number)
    .refine((value) => value <= 100, 'Use a number from 0 to 100.')
    .optional(),
  // true: only trainees never sent to a company. false: no filter.
  neverSent: z.enum(['true', 'false'], 'Use true or false.').optional(),
  // How many come back: the add box shows a few, the panel shows everyone
  limit: wholeNumber(1, 200, 'Use a whole number from 1 to 200.').optional(),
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

// Cohorts module schemas: what the tracks and cohorts pages are allowed to send.

import { z } from 'zod'
import { dateSchema, searchSchema } from '../../common/schemas'

export const cohortStatusSchema = z.enum(['Upcoming', 'InTraining', 'Closed'])
export const staffPositionSchema = z.enum(['Lead', 'Instructor', 'Assistant'])

// Ids sent in a JSON body, ex: { "userId": 3 }
const bodyIdSchema = z.int('Must be a whole number.').min(1).max(2147483647)

// GET /api/tracks?search=full
export const listTracksSchema = z.object({ search: searchSchema }).strict()

// Ids sent in the query string, ex: ?trackId=1
const queryIdSchema = z
  .string()
  .regex(/^\d+$/, 'Must be a whole number.')
  .transform(Number)
  .pipe(bodyIdSchema)

// GET /api/cohorts?status=Upcoming&trackId=1
export const listCohortsSchema = z.strictObject({
  status: cohortStatusSchema.optional(),
  trackId: queryIdSchema.optional(),
})

// POST /api/cohorts and PUT /api/cohorts/:id. The cohort's name is "Cohort" and its number.
// The database checks the dates too (chk_cohort_dates), this gives the clearer message first.
export const cohortBodySchema = z
  .strictObject({
    cohortNumber: z.int('Use a whole number.').min(1, 'Use a number above 0.').max(10000),
    trackId: z.int('Pick a track.').min(1, 'Pick a track.').max(2147483647),
    startDate: dateSchema,
    endDate: dateSchema,
    status: cohortStatusSchema,
  })
  .refine((cohort) => cohort.endDate > cohort.startDate, {
    path: ['endDate'],
    message: 'The end date must be after the start date.',
  })

// POST /api/cohorts/:id/staff
export const assignStaffSchema = z.strictObject({
  userId: bodyIdSchema,
  trackId: bodyIdSchema,
  position: staffPositionSchema,
})

export type ListTracksQuery = z.infer<typeof listTracksSchema>
export type ListCohortsQuery = z.infer<typeof listCohortsSchema>
export type CohortStatus = z.infer<typeof cohortStatusSchema>
export type StaffPosition = z.infer<typeof staffPositionSchema>
export type CohortInput = z.infer<typeof cohortBodySchema>
export type AssignStaffInput = z.infer<typeof assignStaffSchema>

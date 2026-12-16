// Cohorts module schemas: tracks now, cohorts, enrollments and cohort staff on Day 3 (SCRUM-27).

import { z } from 'zod'
import { searchSchema } from '../../common/schemas'

// GET /api/tracks?search=full
export const listTracksSchema = z.object({ search: searchSchema }).strict()

export type ListTracksQuery = z.infer<typeof listTracksSchema>

import { z } from 'zod'
import { emailSchema, dateSchema, searchSchema } from '../../common/schemas'
// POST /api/trainees
export const createTraineeSchema = z
  .object({
    fullName: z.string().trim().min(1, 'Full name is required.').max(100),
    email: emailSchema,
    temporaryPassword: z
      .string()
      .min(8, 'Use at least 8 characters.')
      .refine(
        (value) => value === '' || value.trim().length > 0,
        'The password cannot be only spaces.',
      )
      .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Use at most 72 characters.'),
    cohortId: z.number().int().positive(),
    joinedAt: dateSchema,
  })
  .strict()

export type CreateTraineeBody = z.infer<typeof createTraineeSchema>
// GET /api/trainees
export const listTraineesSchema = z
  .object({
    cohortId: z.coerce.number().int().positive().optional(),
    search: searchSchema,
  })
  .strict()

export type ListTraineesQuery = z.infer<typeof listTraineesSchema>
// PATCH /api/trainees/:id/enrollment
export const updateEnrollmentSchema = z
  .object({
    status: z.enum(['Enrolled', 'InTraining', 'Graduated', 'Dropped']),
  })
  .strict()

export type UpdateEnrollmentBody = z.infer<typeof updateEnrollmentSchema>

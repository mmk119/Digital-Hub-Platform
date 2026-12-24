import { z } from 'zod'

export const stipendQuerySchema = z.strictObject({
  month: z
    .string()
    .regex(/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM.')
    .optional(),
})

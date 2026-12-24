import { z } from 'zod'
import { dateSchema, emailSchema, phoneSchema, searchSchema } from '../../common/schemas'

export const companyBodySchema = z
  .object({
    companyName: z.string().trim().min(1).max(150),
    description: z.string().trim().optional(),
    field: z.string().trim().max(100).optional(),
    location: z.string().trim().max(100).optional(),
    contactName: z.string().trim().min(1).max(100),
    contactRole: z.string().trim().max(100).optional(),
    contactPhone: phoneSchema.optional(),
    contactEmail: emailSchema,
  })
  .strict()

export const companyQuerySchema = z
  .object({
    search: searchSchema,
    field: z.string().trim().min(1).max(100).optional(),
  })
  .strict()

export type CompanyBody = z.infer<typeof companyBodySchema>
export type CompanyQuery = z.infer<typeof companyQuerySchema>

// Multipart fields and query parameters arrive as strings.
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

export const hiringStatusSchema = z.enum(['Open', 'Matching', 'Sent', 'Closed', 'Cancelled'])

// Validate fields sent with a PDF or pasted JD.
export const hiringRequestBodySchema = z.strictObject({
  companyId: positiveIntegerSchema,
  roleTitle: z
    .string()
    .trim()
    .min(1, 'Enter the role title.')
    .max(150, 'Role title cannot be longer than 150 characters.'),
  developersNeeded: positiveIntegerSchema,
  deadline: dateSchema.optional(),
  jdText: z
    .string()
    .trim()
    .min(50, 'Enter at least 50 characters for the job description.')
    .max(20000, 'Job description cannot be longer than 20,000 characters.')
    .optional(),
})

// Optional filters for the hiring requests list.
export const hiringRequestQuerySchema = z.strictObject({
  status: hiringStatusSchema.optional(),
  companyId: positiveIntegerSchema.optional(),
})

// Only cancellation and closing are handled by this endpoint.
export const hiringRequestStatusSchema = z.strictObject({
  status: z.enum(['Cancelled', 'Closed']),
})

export type HiringStatus = z.infer<typeof hiringStatusSchema>
export type HiringRequestBody = z.infer<typeof hiringRequestBodySchema>
export type HiringRequestQuery = z.infer<typeof hiringRequestQuerySchema>
export type HiringRequestStatus = z.infer<typeof hiringRequestStatusSchema>

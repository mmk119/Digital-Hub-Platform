import { z } from 'zod'
import { emailSchema, phoneSchema, searchSchema } from '../../common/schemas'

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

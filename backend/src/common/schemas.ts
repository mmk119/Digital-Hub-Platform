import { z } from 'zod'
import { HttpError } from '../errors/HttpError'

// Validate input using any schema
export function parseInput<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input)

  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.map(String).join('.') || 'input',
      message: issue.message,
    }))

    throw new HttpError(400, 'Validation failed.', details)
  }

  return result.data
}

// Validate route ids like /api/tracks/3
export function parseId(value: unknown, label = 'Id'): number {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new HttpError(400, `${label} must be a positive integer.`)
  }

  const id = Number(value)

  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
    throw new HttpError(400, `${label} is out of range.`)
  }

  return id
}

// Pagination: ?page=1&limit=10
export const paginationSchema = z.object({
  page: z
    .string()
    .regex(/^\d+$/, 'Page must be a positive integer.')
    .transform(Number)
    .pipe(z.number().int().min(1).max(1000000))
    .default(1),
  limit: z
    .string()
    .regex(/^\d+$/, 'Limit must be a positive integer.')
    .transform(Number)
    .pipe(z.number().int().min(1).max(100))
    .default(10),
})

export const emailSchema = z.string().trim().toLowerCase().max(150).pipe(z.email())

export const phoneSchema = z
  .string()
  .trim()
  .min(6)
  .max(30)
  .regex(/^\+?[0-9 ]+$/, 'Invalid phone number.')

export const dateSchema = z.iso.date()

export const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:MM format.')

// A month like 2026-12, used by the attendance register and exports
export const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must look like 2026-12.')

export const orderSchema = z.enum(['asc', 'desc']).default('asc')

export const searchSchema = z
  .string()
  .trim()
  .min(1, 'Search cannot be empty.')
  .max(100, 'Search cannot be longer than 100 characters.')
  .optional()

// Shared list query parameters: page, limit, search and order
export const listQuerySchema = paginationSchema.extend({
  search: searchSchema,
  order: orderSchema,
})

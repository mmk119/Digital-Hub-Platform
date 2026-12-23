// Staff module schemas: what the staff accounts page is allowed to send.

import { z } from 'zod'
import { emailSchema, searchSchema } from '../../common/schemas'

// Every role except Trainee: trainees are added from the trainees page
export const staffRoleSchema = z.enum(['Director', 'Admin', 'Trainer', 'EmploymentOfficer'])

const fullNameSchema = z.string().trim().min(1, 'Full name is required.').max(100)

// bcrypt only reads the first 72 bytes, so a longer password is refused
const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .refine((value) => value === '' || value.trim().length > 0, 'The password cannot be only spaces.')
  .refine((value) => Buffer.byteLength(value) <= 72, 'Use at most 72 characters.')

// GET /api/staff?role=Trainer&active=true&search=rim
export const listStaffSchema = z.strictObject({
  role: staffRoleSchema.optional(),
  active: z.enum(['true', 'false']).optional(),
  search: searchSchema,
})

// POST /api/staff
export const createStaffSchema = z.strictObject({
  fullName: fullNameSchema,
  email: emailSchema,
  role: staffRoleSchema,
  temporaryPassword: passwordSchema,
})

// PUT /api/staff/:id
export const updateStaffSchema = z.strictObject({
  fullName: fullNameSchema,
  role: staffRoleSchema,
})

// PATCH /api/staff/:id/status
export const staffStatusSchema = z.strictObject({
  isActive: z.boolean(),
})

export type StaffRole = z.infer<typeof staffRoleSchema>
export type ListStaffQuery = z.infer<typeof listStaffSchema>
export type CreateStaffInput = z.infer<typeof createStaffSchema>
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>

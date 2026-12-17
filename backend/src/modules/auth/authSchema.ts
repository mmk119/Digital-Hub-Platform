// Auth module schemas: what the sign in form is allowed to send.

import { z } from 'zod'
import { emailSchema } from '../../common/schemas'

export const loginSchema = z.strictObject({
  email: emailSchema,
  // bcrypt only reads the first 72 bytes, so a longer password is refused
  password: z
    .string()
    .min(1, 'Password is required.')
    .refine((password) => Buffer.byteLength(password) <= 72, 'Password is too long.'),
})

export type LoginInput = z.infer<typeof loginSchema>

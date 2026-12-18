// Trainees module: Validates editable profile fields.
import { z } from 'zod'
import { phoneSchema } from '../../common/schemas'

const optionalText = z
  .string()
  .trim()
  .nullable()
  .transform((value) => value || null)

export const profileSchema = z.strictObject({
  phone: optionalText.pipe(phoneSchema.nullable()),
  githubUrl: optionalText.pipe(
    z
      .string()
      .max(255)
      .regex(/^https:\/\/github\.com\/[\w-]+\/?$/i, 'Enter a GitHub profile URL.')
      .nullable(),
  ),
  bio: optionalText.pipe(z.string().max(1000).nullable()),
  skills: optionalText.pipe(z.string().max(500).nullable()),
})

export type ProfileInput = z.infer<typeof profileSchema>

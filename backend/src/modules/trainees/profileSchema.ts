// Trainees module: Validates editable profile fields.
import { z } from 'zod'
import { phoneSchema } from '../../common/schemas'

const optionalText = z
  .string()
  .trim()
  .nullable()
  .transform((value) => value || null)

// A link may be left out, null or empty: all three mean "no link"
const optionalLink = z
  .string()
  .trim()
  .nullish()
  .transform((value) => value || null)

const linkedinMessage = 'Enter a LinkedIn profile URL.'
const portfolioMessage = 'Enter a link that starts with https://.'

export const profileSchema = z.strictObject({
  phone: optionalText.pipe(phoneSchema.nullable()),
  githubUrl: optionalText.pipe(
    z
      .string()
      .max(255)
      .regex(/^https:\/\/github\.com\/[\w-]+\/?$/i, 'Enter a GitHub profile URL.')
      .nullable(),
  ),
  linkedinUrl: optionalLink.pipe(
    z
      .string()
      .max(255, linkedinMessage)
      .regex(/^https:\/\/(www\.)?linkedin\.com\/in\/[\p{L}\p{M}\p{N}_%-]+\/?$/iu, linkedinMessage)
      .nullable(),
  ),
  portfolioUrl: optionalLink.pipe(
    z
      .string()
      .max(255, portfolioMessage)
      .refine(
        (value) => /^https:\/\/[^\s/?#]\S*$/i.test(value) && URL.canParse(value),
        portfolioMessage,
      )
      .nullable(),
  ),
  bio: optionalText.pipe(z.string().max(1000).nullable()),
  skills: optionalText.pipe(z.string().max(500).nullable()),
})

export type ProfileInput = z.infer<typeof profileSchema>

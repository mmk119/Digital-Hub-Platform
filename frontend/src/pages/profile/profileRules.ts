// My profile: the rules the form checks before saving, the same as the API's.
import { z } from 'zod'

export const GITHUB_URL = /^https:\/\/github\.com\/[\w-]+\/?$/i
export const LINKEDIN_URL = /^https:\/\/(www\.)?linkedin\.com\/in\/[\p{L}\p{M}\p{N}_%-]+\/?$/iu

export function isHttpsUrl(value: string): boolean {
  return /^https:\/\/[^\s/?#]\S*$/i.test(value) && URL.canParse(value)
}

// The form holds text; an empty box is sent as null
function optional(valid: (value: string) => boolean, message: string) {
  return z
    .string()
    .trim()
    .refine((value) => !value || valid(value), message)
    .transform((value) => value || null)
}

export const profileSchema = z.object({
  skills: optional((value) => value.length <= 500, 'Use 500 characters or fewer.'),
  githubUrl: optional(
    (value) => value.length <= 255 && GITHUB_URL.test(value),
    'Enter a GitHub profile URL.',
  ),
  linkedinUrl: optional(
    (value) => value.length <= 255 && LINKEDIN_URL.test(value),
    'Enter a LinkedIn profile URL.',
  ),
  portfolioUrl: optional(
    (value) => value.length <= 255 && isHttpsUrl(value),
    'Enter a link that starts with https://.',
  ),
  phone: optional(
    (value) => value.length >= 6 && value.length <= 30 && /^\+?[0-9 ]+$/.test(value),
    'Invalid phone number.',
  ),
  bio: optional((value) => value.length <= 1000, 'Use 1000 characters or fewer.'),
})

export type ProfileValues = z.input<typeof profileSchema>
export type CheckedProfile = z.output<typeof profileSchema>

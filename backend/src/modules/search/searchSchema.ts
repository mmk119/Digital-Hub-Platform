// Search module: checks the text typed in the top bar search box (SCRUM-96).
import { z } from 'zod'

// GET /api/search?q=bil
export const searchQuerySchema = z.strictObject({
  q: z
    .string('Type something to search.')
    .trim()
    .max(100, 'Use at most 100 characters.')
    // One character finds too much, except a cohort number like "4"
    .refine((text) => text.length >= 2 || /^\d$/.test(text), 'Type at least 2 characters.'),
})

export type SearchQuery = z.infer<typeof searchQuerySchema>

// The same ILIKE patterns every search in the app uses
export { likePattern, prefixPattern } from '../../utils/like'

// "4", "cohort 4" or "Cohort 4" all mean cohort number 4
export function cohortNumberIn(text: string): number | null {
  const found = /^(?:cohort\s*)?(\d{1,9})$/i.exec(text.trim())
  return found ? Number(found[1]) : null
}

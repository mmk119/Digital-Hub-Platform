// Validate absence requests using the same rules as the API.
import { z } from 'zod'

const reasonMessage = 'Write a reason of 10 to 500 characters.'

export const absenceSchema = z
  .strictObject({
    startDate: z.iso.date({
      error: 'Choose a valid start date.',
    }),

    endDate: z.iso.date({
      error: 'Choose a valid end date.',
    }),

    reason: z
      .string({ error: reasonMessage })
      .trim()
      .min(10, reasonMessage)
      .max(500, reasonMessage),
  })
  .refine((values) => values.endDate >= values.startDate, {
    path: ['endDate'],
    message: 'End date must be on or after start date.',
  })

export type AbsenceInput = z.infer<typeof absenceSchema>

// Calculate the earliest allowed start date using Beirut time.
export function earliestAbsenceDate() {
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Beirut',
  }).format(new Date())

  const date = new Date(today + 'T00:00:00Z')

  date.setUTCDate(date.getUTCDate() - 7)

  return date.toISOString().slice(0, 10)
}

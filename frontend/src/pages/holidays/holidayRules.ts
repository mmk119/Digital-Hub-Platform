// Holidays page (SCRUM-99): the "Add a holiday" rules, the same limits and messages as the API.
import { z } from 'zod'

export type Holiday = { date: string; name: string }

const nameMessage = 'Write the name of the holiday.'

export const holidaySchema = z.object({
  date: z.iso.date({ error: 'Choose a date.' }),
  name: z
    .string({ error: nameMessage })
    .trim()
    .min(1, nameMessage)
    .max(100, 'Keep the name to 100 characters or fewer.'),
})

// What the form holds, and what it gives once checked (the name trimmed)
export type HolidayValues = z.input<typeof holidaySchema>
export type CheckedHoliday = z.output<typeof holidaySchema>

// Today in Beirut as YYYY-MM-DD, the same day the API counts from
export function todayInBeirut(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Beirut' }).format(now)
}

// ex: "Friday, December 25, 2026", read at noon so no time zone moves the day
export function longDate(date: string): string {
  return new Date(date + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

// Upcoming holidays first (today included), soonest first, then the past ones, latest first
export function splitHolidays(holidays: Holiday[], today: string) {
  const upcoming = holidays
    .filter((h) => h.date >= today)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
  const past = holidays.filter((h) => h.date < today).sort((a, b) => (a.date > b.date ? -1 : 1))
  return { upcoming, past }
}

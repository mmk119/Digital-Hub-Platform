// Attendance module: validate a complete class register before writing it.
import { z } from 'zod'
import { dateSchema } from '../../common/schemas'

const recordSchema = z
  .strictObject({
    traineeId: z.int().positive().max(2147483647),
    status: z.enum(['Present', 'Late', 'Absent', 'Excused']),
    arrivalTime: z.iso.time({ precision: -1 }).nullish(),
  })
  .refine((row) => (row.status === 'Late') === (row.arrivalTime != null), {
    path: ['arrivalTime'],
    message: 'Enter an arrival time only for a late trainee.',
  })

export const attendanceSchema = z
  .strictObject({
    date: dateSchema,
    mode: z.enum(['Onsite', 'Remote']),
    records: z.array(recordSchema).min(1),
  })
  .refine(({ records }) => new Set(records.map((r) => r.traineeId)).size === records.length, {
    path: ['records'],
    message: 'Each trainee must appear once.',
  })

export type AttendanceInput = z.infer<typeof attendanceSchema>

export const registerQuery = z.strictObject({
  month: z.string().regex(/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM.'),
})

const reasonMessage = 'Write a reason of 10 to 500 characters.'
const cohortMessage = 'Choose a cohort from the list.'

export const absenceBody = z
  .strictObject({
    startDate: dateSchema,
    endDate: dateSchema,
    reason: z
      .string({ error: reasonMessage })
      .trim()
      .min(10, reasonMessage)
      .max(500, reasonMessage),
  })
  .refine((v) => v.endDate >= v.startDate, {
    path: ['endDate'],
    message: 'End date must be on or after start date.',
  })

export const decisionBody = z.strictObject({
  status: z.enum(['Approved', 'Rejected'], {
    error: 'Choose Approved or Rejected.',
  }),
})

export const absenceFilters = z.strictObject({
  status: z.enum(['Pending', 'Approved', 'Rejected']).optional(),
  cohortId: z
    .string({ error: cohortMessage })
    .regex(/^[1-9]\d*$/, cohortMessage)
    .transform(Number)
    .pipe(z.int({ error: cohortMessage }).positive(cohortMessage).max(2147483647, cohortMessage))
    .optional(),
})

export type AbsenceInput = z.infer<typeof absenceBody>
export type AbsenceFilters = z.infer<typeof absenceFilters>
export type Decision = z.infer<typeof decisionBody>['status']

// SCRUM-99: the same limits and messages as the "Add a holiday" form
const holidayDate = z.iso.date({ error: 'Choose a date.' })
const nameMessage = 'Write the name of the holiday.'

export const holidayBody = z.strictObject({
  date: holidayDate,
  name: z
    .string({ error: nameMessage })
    .trim()
    .min(1, nameMessage)
    .max(100, 'Keep the name to 100 characters or fewer.'),
})

export const holidayRange = z
  .strictObject({ from: holidayDate.optional(), to: holidayDate.optional() })
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ['to'],
    message: 'The end date must be on or after the start date.',
  })

export type HolidayInput = z.infer<typeof holidayBody>
export type HolidayRange = z.infer<typeof holidayRange>

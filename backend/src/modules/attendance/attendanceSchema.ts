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

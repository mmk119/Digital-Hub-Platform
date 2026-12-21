// Attendance page: the rules the form checks before saving, the same as the API's.
// (Not named attendanceForm.ts: Windows would mix it up with AttendanceForm.tsx.)
import { z } from 'zod'
import { marks } from './attendance'

export const attendanceForm = z.object({
  mode: z.enum(['Onsite', 'Remote']),
  records: z.array(
    z
      .object({
        traineeId: z.number(),
        status: z
          .enum(marks)
          .nullable()
          .refine((status) => status !== null, 'Mark this trainee.'),
        arrivalTime: z.string().nullable(),
      })
      // A late trainee needs a time like 09:15; anyone else has none
      .superRefine((row, ctx) => {
        if (row.status === 'Late' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.arrivalTime ?? '')) {
          ctx.addIssue({
            code: 'custom',
            path: ['arrivalTime'],
            message: 'Enter the arrival time.',
          })
        }
      }),
  ),
})

// What the form holds (a mark can still be empty), and what it gives once checked
export type AttendanceValues = z.input<typeof attendanceForm>
export type CheckedAttendance = z.output<typeof attendanceForm>

// The time it is now in Beirut, as the time box wants it: "09:15"
export function nowInBeirut(now = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Beirut',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now)
}

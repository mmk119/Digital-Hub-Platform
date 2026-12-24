// Attendance page: the rules the form checks before saving, the same as the API's.
// (Not named attendanceForm.ts: Windows would mix it up with AttendanceForm.tsx.)
import { z } from 'zod'
import { marks, type Mark } from './attendance'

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

// How late after 9:00, ex: 10:30 gives "1h 30m"; null for 9:00 or earlier, or no valid time (SCRUM-98)
export const DAY_START = '09:00'
export function lateBy(arrivalTime: string | null | undefined): string | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(arrivalTime ?? '')
  if (!match) return null
  const minutes = Number(match[1]) * 60 + Number(match[2]) - 9 * 60
  if (minutes <= 0) return null
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours ? `${hours}h` : '', rest ? `${rest}m` : ''].filter(Boolean).join(' ')
}

// A Late mark says when and how late, ex: "Late, 10:30 (1h 30m)" (SCRUM-98)
export function markTitle(mark: Mark, arrivalTime?: string | null): string {
  if (mark !== 'Late' || !arrivalTime) return mark
  const late = lateBy(arrivalTime)
  return late ? `Late, ${arrivalTime} (${late})` : `Late, ${arrivalTime}`
}

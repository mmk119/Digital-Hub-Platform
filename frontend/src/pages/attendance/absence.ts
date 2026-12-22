// Shared request response and calendar formatting for staff and trainees.
export const statuses = ['Pending', 'Approved', 'Rejected'] as const
export type Status = (typeof statuses)[number]
export type Decision = Exclude<Status, 'Pending'>
export interface Absence {
  id: number
  fullName: string
  traineeId: number
  cohortId: number | null
  cohortNumber: number | null
  startDate: string
  endDate: string
  reason: string
  status: Status
  reviewedAt: string | null
  reviewedBy: number | null
}
const format = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
export function dateRange(row: Absence) {
  const start = format.format(new Date(row.startDate))
  return row.startDate === row.endDate
    ? start
    : start + ' – ' + format.format(new Date(row.endDate))
}

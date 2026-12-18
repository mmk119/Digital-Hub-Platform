// Attendance page: shared response types and the four possible marks.
export const marks = ['Present', 'Late', 'Absent', 'Excused'] as const
export type Mark = (typeof marks)[number]
export type Entry = {
  traineeId: number
  fullName: string
  status: Mark | null
  arrivalTime: string | null
}
export type Day = {
  dayId: number | null
  cohortId: number
  date: string
  mode: 'Onsite' | 'Remote'
  records: Entry[]
}
export type Cohort = { cohortId: number; cohortNumber: number; today: string }

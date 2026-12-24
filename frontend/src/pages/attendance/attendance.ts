// Attendance page: shared response types and the four possible marks.
export const marks = ['Present', 'Late', 'Absent', 'Excused'] as const
export type Mark = (typeof marks)[number]
// What a trainer can choose: Excused only comes from an approved absence request (SCRUM-98)
export const choices = ['Present', 'Late', 'Absent'] as const satisfies readonly Mark[]
export type Entry = {
  traineeId: number
  fullName: string
  status: Mark | null
  arrivalTime: string | null
  // An approved absence request covers this day, so the row is locked
  approvedLeave: boolean
}
export type Day = {
  dayId: number | null
  cohortId: number
  date: string
  mode: 'Onsite' | 'Remote'
  records: Entry[]
}
export type Cohort = { cohortId: number; cohortNumber: number; today: string }

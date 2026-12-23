// Types for the trainee's personal attendance and absence history.

export type AttendanceStatus =
  | 'Present'
  | 'Late'
  | 'Absent'
  | 'Excused'

export type AttendanceMode = 'Onsite' | 'Remote'

export interface AttendanceDay {
  date: string
  mode: AttendanceMode
  status: AttendanceStatus | null
  arrivalTime: string | null
}

export interface MyAttendance {
  days: AttendanceDay[]
  rate: number | null
  minRate: number
}

export type AbsenceStatus = 'Pending' | 'Approved' | 'Rejected'

export interface MyAbsenceRequest {
  id: number
  startDate: string
  endDate: string
  reason: string
  status: AbsenceStatus
  reviewedBy: number | null
  reviewedByName: string | null
  reviewedAt: string | null
  createdAt: string
}
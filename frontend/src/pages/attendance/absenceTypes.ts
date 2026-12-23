export type AbsenceStatus = 'Pending' | 'Approved' | 'Rejected'

export type AbsenceDecision = 'Approved' | 'Rejected'

export interface AbsenceRequest {
  id: number
  traineeId: number
  fullName: string
  cohortId: number | null
  cohortNumber: number | null
  startDate: string
  endDate: string
  reason: string
  status: AbsenceStatus
  reviewedBy: number | null
  reviewedByName: string | null
  reviewedAt: string | null
  createdAt: string
}

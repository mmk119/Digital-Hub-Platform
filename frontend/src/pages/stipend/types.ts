export type StipendStatus = 'Present' | 'Late' | 'Absent' | 'Excused'

export interface Stipend {
  month: string
  total: number
  fullDays: number
  lateDays: number
  absentDays: number
  excusedDays: number
  // A trainer sees only their cohorts; true when the month also has days in another cohort
  partial: boolean
  days: { date: string; status: StipendStatus; arrivalTime: string | null; amount: number }[]
}

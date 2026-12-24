export type StipendStatus = 'Present' | 'Late' | 'Absent' | 'Excused'

export interface Stipend {
  month: string
  total: number
  fullDays: number
  lateDays: number
  absentDays: number
  excusedDays: number
  days: { date: string; status: StipendStatus; arrivalTime: string | null; amount: number }[]
}

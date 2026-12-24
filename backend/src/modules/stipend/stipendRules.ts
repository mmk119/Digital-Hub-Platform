// SCRUM-101: calculate in cents, rounding each day before summing.
export type StipendStatus = 'Present' | 'Late' | 'Absent' | 'Excused'

export interface StipendMark {
  date: string
  status: StipendStatus
  arrivalTime: string | null
}

export interface Stipend {
  month: string
  total: number
  fullDays: number
  lateDays: number
  absentDays: number
  excusedDays: number
  days: (StipendMark & { amount: number })[]
}

// What the API sends: the stipend, and whether a trainer's view leaves out another cohort's days
export interface StipendResponse extends Stipend {
  partial: boolean
}

const FULL_DAY_CENTS = 750
const START_MINUTES = 9 * 60
const END_MINUTES = 16 * 60

export function dailyCents(status: StipendStatus, arrivalTime: string | null): number {
  if (status === 'Present') return FULL_DAY_CENTS
  if (status !== 'Late' || !arrivalTime || !/^([01]\d|2[0-3]):[0-5]\d$/.test(arrivalTime)) {
    return 0
  }
  const [hours, minutes] = arrivalTime.split(':').map(Number)
  const arrival = hours * 60 + minutes
  const worked = Math.max(0, END_MINUTES - Math.max(START_MINUTES, arrival))
  return Math.round((FULL_DAY_CENTS * worked) / (END_MINUTES - START_MINUTES))
}

export function calculateStipend(month: string, marks: StipendMark[]): Stipend {
  let totalCents = 0
  const result: Stipend = {
    month,
    total: 0,
    fullDays: 0,
    lateDays: 0,
    absentDays: 0,
    excusedDays: 0,
    days: [],
  }
  for (const mark of marks) {
    const cents = dailyCents(mark.status, mark.arrivalTime)
    totalCents += cents
    if (mark.status === 'Present') result.fullDays++
    else if (mark.status === 'Late') result.lateDays++
    else if (mark.status === 'Absent') result.absentDays++
    else result.excusedDays++
    result.days.push({ ...mark, amount: cents / 100 })
  }
  result.total = totalCents / 100
  return result
}

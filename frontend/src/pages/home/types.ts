export type TraineeHome = {
  fullName: string
  cohortName: string | null
  today: {
    status: 'Present' | 'Late' | 'Absent' | 'Excused'
    mode: 'Onsite' | 'Remote'
  } | null
  rate: number | null
  minRate: number
  pendingAbsenceRequests: number
  placement: {
    stage: 'NotMatched' | 'Matched' | 'Working' | 'Finished'
    companyName: string | null
  }
}

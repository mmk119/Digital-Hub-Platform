export interface Enrollment {
  enrollmentId: number
  cohortId: number
  cohortNumber: number
  joinedAt: string
  leftAt: string | null
  status: 'Enrolled' | 'InTraining' | 'Graduated' | 'Dropped'
  attendanceRate: number | null
  // Absent days (a missing mark counts) out of the days recorded, excused days left out
  absenceRate: number | null
  // Under the attendance minimum in the center's settings
  belowMinimum: boolean
}

// Where a trainee is in matching and placement, most important first:
// the placement, then a list waiting for the company, a list being made, a refusal
export type MatchingStatus =
  'NeverSent' | 'OnList' | 'Waiting' | 'NotAccepted' | 'Working' | 'NotKept' | 'Left'

export const MATCHING_STATUSES: MatchingStatus[] = [
  'NeverSent',
  'OnList',
  'Waiting',
  'NotAccepted',
  'Working',
  'NotKept',
  'Left',
]

// One row of GET /api/trainees: the trainee's active enrollment, or the latest one
export interface TraineeListItem extends Enrollment {
  userId: number
  fullName: string
  email: string
  trackName: string
  matchingStatus: MatchingStatus
  // The company for Not accepted, Working, Not kept and Left; null otherwise
  company: string | null
}

export interface TraineeProfile {
  userId: number
  fullName: string
  email: string
  phone: string | null
  githubUrl: string | null
  linkedinUrl: string | null
  portfolioUrl: string | null
  bio: string | null
  skills: string | null
  cvFileName: string | null
  placementStatus: string | null
  attendanceRate: number | null
  enrollmentHistory: Enrollment[]
  // The summary at the top of the profile: the current enrollment, or the last one
  absenceRate: number | null
  belowMinimum: boolean
  // The center's attendance minimum (Settings), the one belowMinimum uses
  minRate: number
  matchingStatus: MatchingStatus
  company: string | null
}

// "Works at Olive Cloud", "Not accepted by Cedar Code Studio", or null without a company
export function companyLine(status: MatchingStatus, company: string | null): string | null {
  if (!company) {
    return null
  }
  switch (status) {
    case 'Working':
      return `Works at ${company}`
    case 'NotKept':
      return `Not kept at ${company}`
    case 'Left':
      return `Left ${company}`
    case 'NotAccepted':
      return `Not accepted by ${company}`
    default:
      return null
  }
}

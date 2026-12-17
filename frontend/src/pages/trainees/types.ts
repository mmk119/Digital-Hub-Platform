export interface Enrollment {
  enrollmentId: number
  cohortId: number
  cohortNumber: number
  joinedAt: string
  leftAt: string | null
  status: 'Enrolled' | 'InTraining' | 'Graduated' | 'Dropped'
  attendanceRate: number | null
}

export interface TraineeProfile {
  userId: number
  fullName: string
  email: string
  phone: string | null
  githubUrl: string | null
  bio: string | null
  skills: string | null
  cvFileName: string | null
  placementStatus: string | null
  attendanceRate: number | null
  enrollmentHistory: Enrollment[]
}

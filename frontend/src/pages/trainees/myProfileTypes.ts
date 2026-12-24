export interface ProfileFields {
  phone: string | null
  githubUrl: string | null
  linkedinUrl: string | null
  portfolioUrl: string | null
  bio: string | null
  skills: string | null
}

export interface CvInfo {
  cvFileName: string | null
  warning: string | null
}

export interface MyProfile extends ProfileFields, CvInfo {
  userId: number
  fullName: string
  email: string
}

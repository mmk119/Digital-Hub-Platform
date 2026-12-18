// Staff accounts page: the shapes the staff API sends back, and the words people see.

import { ROLE_LABELS } from '../../auth/roles'

export type StaffRole = 'Director' | 'Admin' | 'Trainer' | 'EmploymentOfficer'

export const STAFF_ROLES: StaffRole[] = ['Director', 'Admin', 'Trainer', 'EmploymentOfficer']

export interface StaffMember {
  userId: number
  fullName: string
  email: string
  role: StaffRole
  isActive: boolean
  isLead: boolean
  cohorts: { cohortId: number; cohortNumber: number }[]
}

// "Lead trainer" for a lead, otherwise the role, ex: "Employment officer"
export function staffRoleLabel(member: StaffMember): string {
  return member.role === 'Trainer' && member.isLead ? 'Lead trainer' : ROLE_LABELS[member.role]
}

// Trainers teach in some cohorts; the other roles work with every cohort
export function cohortsLabel(member: StaffMember): string {
  if (member.role !== 'Trainer') {
    return 'All cohorts'
  }

  return member.cohorts.length
    ? member.cohorts.map((cohort) => `Cohort ${cohort.cohortNumber}`).join(', ')
    : 'No cohort yet'
}

// The five roles from the database (user_role), and where each one starts after signing in.

export type Role = 'Director' | 'Admin' | 'Trainer' | 'EmploymentOfficer' | 'Trainee'

// The signed in person, as GET /api/auth/me returns it
export interface AuthUser {
  userId: number
  fullName: string
  email: string
  role: Role
  // A trainer who is Lead in a cohort that isn't closed can run AI matching
  isLead: boolean
}

export const ROLE_LABELS: Record<Role, string> = {
  Director: 'Director',
  Admin: 'Admin',
  Trainer: 'Trainer',
  EmploymentOfficer: 'Employment officer',
  Trainee: 'Trainee',
}

// SCRUM-24: where each role lands after signing in
export const HOME_PATHS: Record<Role, string> = {
  Director: '/overview',
  Admin: '/overview',
  Trainer: '/attendance',
  EmploymentOfficer: '/hiring-requests',
  Trainee: '/home',
}

// The line under the name in the sidebar, ex: "Lead trainer"
export function roleLabel(user: AuthUser): string {
  return user.role === 'Trainer' && user.isLead ? 'Lead trainer' : ROLE_LABELS[user.role]
}

export const STAFF_ROLES: Role[] = ['Director', 'Admin', 'Trainer', 'EmploymentOfficer']

export function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/)
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? parts[parts.length - 1][0] : ''
  return (first + last).toUpperCase()
}

// Seed users to switch between in development, until real sign in lands (SCRUM-24).
// The ids match backend/database/seeds, so the API sees the same person.

import type { AuthUser } from './roles'

export const DEV_USERS: AuthUser[] = [
  { userId: 1, fullName: 'Joseph Atallah', role: 'Director', subtitle: 'Director' },
  { userId: 2, fullName: 'Razan Aata', role: 'Admin', subtitle: 'Admin' },
  {
    userId: 3,
    fullName: 'Rim Al Mahmoud',
    role: 'Trainer',
    isLead: true,
    subtitle: 'Lead trainer',
  },
  { userId: 4, fullName: 'Mohammad Dawi', role: 'Trainer', subtitle: 'Instructor' },
  {
    userId: 9,
    fullName: 'Mona Yehia',
    role: 'EmploymentOfficer',
    subtitle: 'Employment officer',
  },
  { userId: 12, fullName: 'Jeneen Abou Laila', role: 'Trainee', subtitle: 'Trainee' },
]

const STORAGE_KEY = 'dhp.devUserId'

export function readDevUserId(): number {
  try {
    const stored = Number(window.localStorage.getItem(STORAGE_KEY))
    return DEV_USERS.some((user) => user.userId === stored) ? stored : DEV_USERS[0].userId
  } catch {
    return DEV_USERS[0].userId
  }
}

export function saveDevUserId(userId: number): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(userId))
  } catch {
    // Private mode or storage turned off: the switch still works until the page reloads
  }
}

export function findDevUser(userId: number): AuthUser {
  return DEV_USERS.find((user) => user.userId === userId) ?? DEV_USERS[0]
}

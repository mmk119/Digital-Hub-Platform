// Fake sign in for tests and "npm run dev:mocks". Same seed people as the database,
// every account uses Password123!, and Iyad Mansi is the turned off account.

import { http, HttpResponse } from 'msw'
import type { AuthUser } from '../auth/roles'

export const MOCK_PASSWORD = 'Password123!'

export const MOCK_USERS: AuthUser[] = [
  person(1, 'Joseph Atallah', 'Director'),
  person(2, 'Razan Aata', 'Admin'),
  { ...person(3, 'Rim Al Mahmoud', 'Trainer'), isLead: true },
  person(4, 'Mohammad Dawi', 'Trainer'),
  person(9, 'Mona Yehia', 'EmploymentOfficer'),
  person(10, 'Mohammad Kassem', 'Trainee'),
  person(12, 'Jeneen Abou Laila', 'Trainee'),
  person(24, 'Bilal Odeh', 'Trainee'),
]

const TURNED_OFF_EMAIL = 'iyad.mansi@digitalhub.test'

// ex: Rim Al Mahmoud gets rim.almahmoud@digitalhub.test, like the seed
function person(userId: number, fullName: string, role: AuthUser['role']): AuthUser {
  const [first, ...rest] = fullName.toLowerCase().split(' ')
  return {
    userId,
    fullName,
    email: `${first}.${rest.join('')}@digitalhub.test`,
    role,
    isLead: false,
  }
}

let signedInId: number | null = null

// Tests call this to start signed in as a seed user, or null for nobody
export function mockSignIn(userId: number | null): void {
  signedInId = userId
}

export function signedInUser(): AuthUser | undefined {
  return MOCK_USERS.find((user) => user.userId === signedInId)
}

export const authHandlers = [
  http.get('*/api/auth/me', () => {
    const user = signedInUser()
    return user
      ? HttpResponse.json({ data: user })
      : HttpResponse.json({ error: 'Authentication required.' }, { status: 401 })
  }),

  http.post('*/api/auth/login', async ({ request }) => {
    const { email, password } = (await request.json()) as { email: string; password: string }
    const cleanEmail = email.trim().toLowerCase()
    const user = MOCK_USERS.find((person) => person.email === cleanEmail)

    if (cleanEmail === TURNED_OFF_EMAIL && password === MOCK_PASSWORD) {
      return HttpResponse.json(
        { error: 'This account is turned off. Contact the admin.' },
        { status: 403 },
      )
    }

    if (!user || password !== MOCK_PASSWORD) {
      return HttpResponse.json({ error: 'Email or password is wrong.' }, { status: 401 })
    }

    signedInId = user.userId
    return HttpResponse.json({ data: user })
  }),

  http.post('*/api/auth/refresh', () => {
    const user = signedInUser()
    return user
      ? HttpResponse.json({ data: user })
      : HttpResponse.json({ error: 'Please sign in again.' }, { status: 401 })
  }),

  http.post('*/api/auth/logout', () => {
    signedInId = null
    return new HttpResponse(null, { status: 204 })
  }),
]

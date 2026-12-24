// Fake answers for the staff module, the same people as the seed. Owner: Mohammad.

import { http, HttpResponse } from 'msw'
import type { StaffMember } from '../pages/staff/staffTypes'

const cohorts = (...numbers: number[]) =>
  numbers.map((number) => ({ cohortId: number, cohortNumber: number }))

const seedStaff: StaffMember[] = [
  member(1, 'Joseph Atallah', 'Director'),
  member(2, 'Razan Aata', 'Admin'),
  { ...member(3, 'Rim Al Mahmoud', 'Trainer'), isLead: true, cohorts: cohorts(5, 4, 3, 2, 1) },
  { ...member(4, 'Mohammad Dawi', 'Trainer'), cohorts: cohorts(4, 3) },
  member(9, 'Mona Yehia', 'EmploymentOfficer'),
]

function member(userId: number, fullName: string, role: StaffMember['role']): StaffMember {
  const [first, ...rest] = fullName.toLowerCase().split(' ')
  return {
    userId,
    fullName,
    email: `${first}.${rest.join('')}@digitalhub.test`,
    role,
    isActive: true,
    isLead: false,
    cohorts: [],
  }
}

let staff = structuredClone(seedStaff)

// Tests call this so every test starts from the same people
export function resetMockStaff(): void {
  staff = structuredClone(seedStaff)
}

// The add trainee form can't reuse a staff email
export function isStaffEmail(email: string): boolean {
  return staff.some((person) => person.email === email)
}

const notFound = () => HttpResponse.json({ error: 'Staff member not found.' }, { status: 404 })

export const staffHandlers = [
  // The edit page reads one account (SCRUM-107)
  http.get('*/api/staff/:id', ({ params }) => {
    const person = staff.find((member) => member.userId === Number(params.id))
    return person ? HttpResponse.json({ data: person }) : notFound()
  }),
  http.get('*/api/staff', ({ request }) => {
    const params = new URL(request.url).searchParams
    const search = params.get('search')?.toLowerCase() ?? ''
    const role = params.get('role')
    const active = params.get('active')

    return HttpResponse.json({
      data: staff.filter(
        (person) =>
          (!role || person.role === role) &&
          (!active || String(person.isActive) === active) &&
          `${person.fullName} ${person.email}`.toLowerCase().includes(search),
      ),
    })
  }),

  http.post('*/api/staff', async ({ request }) => {
    const body = (await request.json()) as Pick<StaffMember, 'fullName' | 'email' | 'role'>
    const email = body.email.trim().toLowerCase()

    if (staff.some((person) => person.email === email)) {
      return HttpResponse.json({ error: 'This email is already used.' }, { status: 409 })
    }

    const created = { ...member(100 + staff.length, body.fullName.trim(), body.role), email }
    staff.push(created)
    return HttpResponse.json({ data: created }, { status: 201 })
  }),

  http.put('*/api/staff/:id', async ({ params, request }) => {
    const person = staff.find((item) => item.userId === Number(params.id))
    if (!person) return notFound()

    const body = (await request.json()) as Pick<StaffMember, 'fullName' | 'role'>
    Object.assign(person, { fullName: body.fullName.trim(), role: body.role })
    return HttpResponse.json({ data: person })
  }),

  http.patch('*/api/staff/:id/status', async ({ params, request }) => {
    const person = staff.find((item) => item.userId === Number(params.id))
    if (!person) return notFound()

    const body = (await request.json()) as { isActive: boolean }
    person.isActive = body.isActive
    return HttpResponse.json({ data: person })
  }),
]

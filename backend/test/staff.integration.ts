// Needs the database: docker compose up -d, then npm run db:reset
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'

// Seed people: 1 director, 2 admin, 3 lead trainer, 4 trainer in cohorts 3 and 4,
// 9 employment officer, 12 trainee
const DIRECTOR = 1
const ADMIN = 2
const LEAD = 3
const TRAINER = 4
const OFFICER = 9
const TRAINEE = 12

let baseUrl: string
let close: () => Promise<void>

// Every email made here starts with this, so after() can delete exactly these accounts
const prefix = `staff-test-${Date.now()}`
let counter = 0

before(async () => {
  ;({ baseUrl, close } = await listen(app))
})

after(async () => {
  await pool.query('DELETE FROM Users WHERE Email LIKE $1', [`${prefix}%`])
  await close()
  await pool.end()
})

function newEmail(): string {
  counter += 1
  return `${prefix}-${counter}@digitalhub.test`
}

async function call(
  method: string,
  path: string,
  asUser?: number,
  body?: object,
): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (asUser) {
    headers['X-Dev-User-Id'] = String(asUser)
  }

  const response = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}

async function createStaff(role = 'Trainer', asUser = DIRECTOR) {
  const response = await call('POST', '/staff', asUser, {
    fullName: 'Lara Mrad',
    email: newEmail(),
    role,
    temporaryPassword: 'Welcome2026!',
  })
  assert.equal(response.status, 201, JSON.stringify(response.body))
  return response.body.data
}

test('The list has every staff account and no trainees', async () => {
  const { status, body } = await call('GET', '/staff', DIRECTOR)
  const rim = body.data.find((member: { userId: number }) => member.userId === LEAD)

  assert.equal(status, 200)
  assert.equal(body.data.length, 9)
  assert.ok(body.data.every((member: { role: string }) => member.role !== 'Trainee'))
  assert.equal(rim.isLead, true)
  // Only the seed cohorts: other test files can add a cohort for Rim while this one runs
  assert.deepEqual(
    rim.cohorts
      .map((cohort: { cohortNumber: number }) => cohort.cohortNumber)
      .filter((cohortNumber: number) => cohortNumber <= 5),
    [5, 4, 3, 2, 1],
  )
  assert.equal(body.data[0].passwordHash, undefined)
})

test('The list filters by role, account status and search', async () => {
  const trainers = await call('GET', '/staff?role=Trainer', ADMIN)
  const search = await call('GET', '/staff?search=DAWI', ADMIN)
  const inactive = await call('GET', '/staff?active=false', ADMIN)
  const wrong = await call('GET', '/staff?role=Trainee', ADMIN)

  assert.ok(trainers.body.data.every((member: { role: string }) => member.role === 'Trainer'))
  assert.deepEqual(
    search.body.data.map((member: { userId: number }) => member.userId),
    [TRAINER],
  )
  assert.ok(inactive.body.data.every((member: { isActive: boolean }) => !member.isActive))
  assert.equal(wrong.status, 400)
})

test('Only the director and the admin can open staff accounts', async () => {
  assert.equal((await call('GET', '/staff')).status, 401)
  assert.equal((await call('GET', '/staff', LEAD)).status, 403)
  assert.equal((await call('GET', '/staff', OFFICER)).status, 403)
  assert.equal((await call('GET', '/staff', TRAINEE)).status, 403)
})

test('A new account can sign in with its temporary password, which is saved as a hash', async () => {
  const member = await createStaff('EmploymentOfficer')
  const saved = await pool.query('SELECT PasswordHash AS "hash" FROM Users WHERE UserID = $1', [
    member.userId,
  ])
  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: member.email, password: 'Welcome2026!' }),
  })

  assert.equal(member.role, 'EmploymentOfficer')
  assert.equal(member.isActive, true)
  assert.match(saved.rows[0].hash, /^\$2[aby]\$12\$/)
  assert.equal(login.status, 200)
  await login.text()
})

test('A used email gets 409, whatever its letter case', async () => {
  const member = await createStaff()
  const again = await call('POST', '/staff', DIRECTOR, {
    fullName: 'Someone Else',
    email: member.email.toUpperCase(),
    role: 'Trainer',
    temporaryPassword: 'Welcome2026!',
  })

  assert.equal(again.status, 409)
  assert.equal(again.body.error, 'This email is already used.')
})

test('Create refuses a short password, a trainee role and unknown fields', async () => {
  const base = { fullName: 'Lara Mrad', email: newEmail(), role: 'Trainer' }

  assert.equal(
    (await call('POST', '/staff', DIRECTOR, { ...base, temporaryPassword: 'short' })).status,
    400,
  )
  assert.equal(
    (
      await call('POST', '/staff', DIRECTOR, {
        ...base,
        role: 'Trainee',
        temporaryPassword: 'Welcome2026!',
      })
    ).status,
    400,
  )
  assert.equal(
    (
      await call('POST', '/staff', DIRECTOR, {
        ...base,
        temporaryPassword: 'Welcome2026!',
        isActive: false,
      })
    ).status,
    400,
  )
})

test("An admin can't create, change or turn off a director", async () => {
  const createDirector = await call('POST', '/staff', ADMIN, {
    fullName: 'New Director',
    email: newEmail(),
    role: 'Director',
    temporaryPassword: 'Welcome2026!',
  })
  const editDirector = await call('PUT', `/staff/${DIRECTOR}`, ADMIN, {
    fullName: 'Joseph Atallah',
    role: 'Director',
  })
  const turnOffDirector = await call('PATCH', `/staff/${DIRECTOR}/status`, ADMIN, {
    isActive: false,
  })
  const promote = await call(
    'PUT',
    `/staff/${(await createStaff('Trainer', ADMIN)).userId}`,
    ADMIN,
    {
      fullName: 'Lara Mrad',
      role: 'Director',
    },
  )

  for (const response of [createDirector, editDirector, turnOffDirector, promote]) {
    assert.equal(response.status, 403)
    assert.equal(response.body.error, "An admin can't create or change a director.")
  }

  // The director can do it
  assert.equal((await createStaff('Admin', DIRECTOR)).role, 'Admin')
})

test('Edit changes the name and the role', async () => {
  const member = await createStaff('Trainer')
  const { status, body } = await call('PUT', `/staff/${member.userId}`, ADMIN, {
    fullName: '  Lara Mrad Haddad ',
    role: 'EmploymentOfficer',
  })

  assert.equal(status, 200)
  assert.equal(body.data.fullName, 'Lara Mrad Haddad')
  assert.equal(body.data.role, 'EmploymentOfficer')
})

test('A trainer still in a cohort keeps the Trainer role, but the name can change', async () => {
  const roleChange = await call('PUT', `/staff/${TRAINER}`, DIRECTOR, {
    fullName: 'Mohammad Dawi',
    role: 'EmploymentOfficer',
  })
  const nameOnly = await call('PUT', `/staff/${TRAINER}`, DIRECTOR, {
    fullName: 'Mohammad Dawi',
    role: 'Trainer',
  })

  assert.equal(roleChange.status, 409)
  assert.equal(nameOnly.status, 200)
})

test('Nobody can turn off their own account or change their own role', async () => {
  const turnOff = await call('PATCH', `/staff/${ADMIN}/status`, ADMIN, { isActive: false })
  const ownRole = await call('PUT', `/staff/${DIRECTOR}`, DIRECTOR, {
    fullName: 'Joseph Atallah',
    role: 'Admin',
  })

  assert.equal(turnOff.status, 400)
  assert.equal(ownRole.status, 400)
})

test('Turning off signs the person out everywhere, and turning on lets them back', async () => {
  const member = await createStaff('Trainer')
  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: member.email, password: 'Welcome2026!' }),
  })
  const cookie = login.headers
    .getSetCookie()
    .map((line) => line.split(';')[0])
    .join('; ')
  await login.text()

  const off = await call('PATCH', `/staff/${member.userId}/status`, ADMIN, { isActive: false })
  const me = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } })
  const refresh = await fetch(`${baseUrl}/api/auth/refresh`, {
    method: 'POST',
    headers: { Cookie: cookie },
  })
  const openTokens = await pool.query(
    'SELECT COUNT(*)::int AS "count" FROM RefreshTokens WHERE UserID = $1 AND RevokedAt IS NULL',
    [member.userId],
  )

  assert.equal(off.status, 200)
  assert.equal(off.body.data.isActive, false)
  assert.equal(me.status, 401)
  assert.equal(refresh.status, 401)
  assert.equal(openTokens.rows[0].count, 0)
  await me.text()
  await refresh.text()

  const on = await call('PATCH', `/staff/${member.userId}/status`, ADMIN, { isActive: true })
  assert.equal(on.body.data.isActive, true)
})

test('A trainee or an unknown id is not a staff member', async () => {
  assert.equal((await call('GET', `/staff/${TRAINEE}`, DIRECTOR)).status, 404)
  assert.equal(
    (await call('PUT', `/staff/${TRAINEE}`, DIRECTOR, { fullName: 'X', role: 'Admin' })).status,
    404,
  )
  assert.equal(
    (await call('PATCH', '/staff/999999/status', DIRECTOR, { isActive: false })).status,
    404,
  )
  assert.equal((await call('GET', '/staff/abc', DIRECTOR)).status, 400)
})

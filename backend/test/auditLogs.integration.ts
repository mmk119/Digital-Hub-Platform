// The audit log and the sign in fixes: failed sign ins, account changes and attendance corrections
// are logged with ids only, an old password hash is upgraded, and a stolen refresh token used
// again signs its owner out everywhere.
import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import bcrypt from 'bcryptjs'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'

const DIRECTOR = 1
const TRAINER = 3
const PASSWORD = 'Password123!'

let baseUrl: string
let close: () => Promise<void>
const users: number[] = []
const cohorts: number[] = []

before(async () => {
  ;({ baseUrl, close } = await listen(app))
})

after(async () => {
  try {
    await pool.query('DELETE FROM AttendanceDays WHERE CohortID = ANY($1)', [cohorts])
    await pool.query('DELETE FROM CohortStaff WHERE CohortID = ANY($1)', [cohorts])
    await pool.query('DELETE FROM Enrollments WHERE TraineeID = ANY($1) OR CohortID = ANY($2)', [
      users,
      cohorts,
    ])
    await pool.query('DELETE FROM Cohorts WHERE CohortID = ANY($1)', [cohorts])
    await pool.query('DELETE FROM RefreshTokens WHERE UserID = ANY($1)', [users])
    await pool.query('DELETE FROM TraineeProfiles WHERE UserID = ANY($1)', [users])
    await pool.query('DELETE FROM Users WHERE UserID = ANY($1)', [users])
  } finally {
    await close()
    await pool.end()
  }
})

function call(path: string, method: string, body?: object, headers: Record<string, string> = {}) {
  return fetch(`${baseUrl}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  })
}

const as = (userId: number) => ({ 'X-Dev-User-Id': String(userId) })

// A staff account that can sign in, with its password hashed at the cost given
async function account(cost: number) {
  const email = `audit-${randomUUID()}@example.test`
  const result = await pool.query<{ id: number }>(
    `INSERT INTO Users (FullName, Email, PasswordHash, Role)
     VALUES ('Audit Test Account', $1, $2, 'Admin') RETURNING UserID AS id`,
    [email, await bcrypt.hash(PASSWORD, cost)],
  )
  users.push(result.rows[0].id)
  return { id: result.rows[0].id, email }
}

function logsFor(entity: string, entityId: number) {
  return pool
    .query<{ userId: number | null; action: string; details: Record<string, unknown> | null }>(
      `SELECT UserID AS "userId", Action AS "action", Details AS "details" FROM AuditLogs
       WHERE Entity = $1 AND EntityID = $2 ORDER BY AuditLogID`,
      [entity, entityId],
    )
    .then((result) => result.rows)
}

function refreshCookie(response: Response): string {
  const line = response.headers.getSetCookie().find((cookie) => cookie.startsWith('refreshToken='))
  assert.ok(line, 'a refresh cookie')
  return line.split(';')[0]
}

test('A failed sign in is logged with nobody signed in, the account id, and no email', async () => {
  const { id, email } = await account(4)
  const unknownBefore = await pool.query<{ n: number }>(
    "SELECT COUNT(*)::int AS n FROM AuditLogs WHERE Action = 'auth.login_failed' AND EntityID IS NULL",
  )

  assert.equal(
    (await call('/auth/login', 'POST', { email, password: 'Wrong-password-1' })).status,
    401,
  )
  const unknown = { email: `nobody-${randomUUID()}@example.test`, password: PASSWORD }
  assert.equal((await call('/auth/login', 'POST', unknown)).status, 401)

  assert.deepEqual(await logsFor('Users', id), [
    { userId: null, action: 'auth.login_failed', details: null },
  ])
  const unknownAfter = await pool.query<{ n: number }>(
    "SELECT COUNT(*)::int AS n FROM AuditLogs WHERE Action = 'auth.login_failed' AND EntityID IS NULL",
  )
  assert.ok(unknownAfter.rows[0].n > unknownBefore.rows[0].n)
  const leaked = await pool.query(
    "SELECT 1 FROM AuditLogs WHERE Details::text ILIKE '%@example.test%' OR Details::text ILIKE '%password%'",
  )
  assert.equal(leaked.rowCount, 0)
})

test('A wrong password and an unknown email take about the same time to answer', async () => {
  const { email } = await account(12)
  const unknown = `nobody-${randomUUID()}@example.test`
  const time = async (address: string) => {
    const runs: number[] = []
    for (let i = 0; i < 3; i++) {
      const start = performance.now()
      await call('/auth/login', 'POST', { email: address, password: 'Wrong-password-1' })
      runs.push(performance.now() - start)
    }
    return runs.sort((x, y) => x - y)[1]
  }
  const wrongPassword = await time(email)
  const unknownEmail = await time(unknown)
  // Before the fix an unknown email answered in about a quarter of the time
  assert.ok(unknownEmail > wrongPassword / 2, `${unknownEmail} ms vs ${wrongPassword} ms`)
})

test('Signing in replaces an older cost 10 hash with a cost 12 one, and the password still works', async () => {
  const { id, email } = await account(10)
  assert.equal((await call('/auth/login', 'POST', { email, password: PASSWORD })).status, 200)
  const stored = await pool.query<{ hash: string }>(
    'SELECT PasswordHash AS hash FROM Users WHERE UserID = $1',
    [id],
  )
  assert.equal(bcrypt.getRounds(stored.rows[0].hash), 12)
  assert.equal((await call('/auth/login', 'POST', { email, password: PASSWORD })).status, 200)
})

test('A refresh token used again within 30 seconds (two tabs) changes nothing', async () => {
  const { email } = await account(4)
  const first = refreshCookie(await call('/auth/login', 'POST', { email, password: PASSWORD }))
  const second = refreshCookie(await call('/auth/refresh', 'POST', undefined, { Cookie: first }))

  // The other tab sends the old token a moment later: refused, but the new one keeps working
  assert.equal((await call('/auth/refresh', 'POST', undefined, { Cookie: first })).status, 401)
  assert.equal((await call('/auth/refresh', 'POST', undefined, { Cookie: second })).status, 200)
})

test('A refresh token used again later was stolen: every token of its owner is revoked', async () => {
  const { id, email } = await account(4)
  const first = refreshCookie(await call('/auth/login', 'POST', { email, password: PASSWORD }))
  const second = refreshCookie(await call('/auth/refresh', 'POST', undefined, { Cookie: first }))
  const otherDevice = refreshCookie(
    await call('/auth/login', 'POST', { email, password: PASSWORD }),
  )
  await pool.query(
    `UPDATE RefreshTokens
     SET CreatedAt = CreatedAt - INTERVAL '3 minutes', RevokedAt = CURRENT_TIMESTAMP - INTERVAL '2 minutes'
     WHERE UserID = $1 AND RevokedAt IS NOT NULL`,
    [id],
  )

  assert.equal((await call('/auth/refresh', 'POST', undefined, { Cookie: first })).status, 401)
  assert.equal((await call('/auth/refresh', 'POST', undefined, { Cookie: second })).status, 401)
  assert.equal(
    (await call('/auth/refresh', 'POST', undefined, { Cookie: otherDevice })).status,
    401,
  )
  assert.deepEqual(await logsFor('Users', id), [
    { userId: null, action: 'auth.refresh_reused', details: null },
  ])
  // Signing in again works
  assert.equal((await call('/auth/login', 'POST', { email, password: PASSWORD })).status, 200)
})

test('Creating, editing and turning off a staff account is logged with who did it', async () => {
  const created = await call(
    '/staff',
    'POST',
    {
      fullName: 'Audit Staff',
      email: `audit-${randomUUID()}@example.test`,
      role: 'Trainer',
      temporaryPassword: 'Temporary-password-1',
    },
    as(DIRECTOR),
  )
  assert.equal(created.status, 201)
  const id = ((await created.json()) as { data: { userId: number } }).data.userId
  users.push(id)
  const stored = await pool.query<{ hash: string }>(
    'SELECT PasswordHash AS hash FROM Users WHERE UserID = $1',
    [id],
  )
  assert.equal(bcrypt.getRounds(stored.rows[0].hash), 12)

  const edit = { fullName: 'Audit Staff Renamed', role: 'EmploymentOfficer' }
  assert.equal((await call(`/staff/${id}`, 'PUT', edit, as(DIRECTOR))).status, 200)
  assert.equal(
    (await call(`/staff/${id}/status`, 'PATCH', { isActive: false }, as(DIRECTOR))).status,
    200,
  )

  assert.deepEqual(await logsFor('Users', id), [
    { userId: DIRECTOR, action: 'staff.create', details: { role: 'Trainer' } },
    {
      userId: DIRECTOR,
      action: 'staff.update',
      details: { previousRole: 'Trainer', role: 'EmploymentOfficer' },
    },
    { userId: DIRECTOR, action: 'staff.status', details: { isActive: false } },
  ])
})

test('Adding a trainee and changing their enrollment is logged', async () => {
  const created = await call(
    '/trainees',
    'POST',
    {
      fullName: 'Audit Trainee',
      email: `audit-${randomUUID()}@example.test`,
      temporaryPassword: 'Temporary-password-1',
      cohortId: 5,
      joinedAt: '2027-03-15',
    },
    as(DIRECTOR),
  )
  assert.equal(created.status, 201)
  const { userId } = ((await created.json()) as { data: { userId: number } }).data
  users.push(userId)
  const dropped = await call(
    `/trainees/${userId}/enrollment`,
    'PATCH',
    { status: 'Dropped' },
    as(DIRECTOR),
  )
  assert.equal(dropped.status, 200)
  const { enrollmentId } = ((await dropped.json()) as { data: { enrollmentId: number } }).data

  assert.deepEqual(await logsFor('Users', userId), [
    {
      userId: DIRECTOR,
      action: 'trainee.create',
      details: { cohortId: 5, joinedAt: '2027-03-15', rejoined: false },
    },
  ])
  assert.deepEqual(await logsFor('Enrollments', enrollmentId), [
    {
      userId: DIRECTOR,
      action: 'trainee.enrollment',
      details: { traineeId: userId, status: 'Dropped' },
    },
  ])
})

test('A correction logs each changed mark and the mode, never the marks that stayed', async () => {
  const cohort = await pool.query<{ id: number; today: string }>(
    `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
     VALUES ($1, 1, CURRENT_DATE - 5, CURRENT_DATE + 5, 'InTraining')
     RETURNING CohortID AS id, (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Beirut')::date::text AS today`,
    [randomInt(1_000_000, 2_000_000_000)],
  )
  const { id: cohortId, today } = cohort.rows[0]
  cohorts.push(cohortId)
  await pool.query(
    "INSERT INTO CohortStaff (CohortID, TrackID, UserID, Position) VALUES ($1, 1, $2, 'Lead')",
    [cohortId, TRAINER],
  )
  const trainees: number[] = []
  for (const name of ['Audit One', 'Audit Two', 'Audit Three']) {
    const user = await pool.query<{ id: number }>(
      `INSERT INTO Users (FullName, Email, PasswordHash, Role)
       VALUES ($1, $2, 'disabled', 'Trainee') RETURNING UserID AS id`,
      [name, `audit-${randomUUID()}@example.test`],
    )
    trainees.push(user.rows[0].id)
    users.push(user.rows[0].id)
    await pool.query(
      'INSERT INTO Enrollments (TraineeID, CohortID, JoinedAt) VALUES ($1, $2, CURRENT_DATE - 3)',
      [user.rows[0].id, cohortId],
    )
  }
  const [one, two, three] = trainees
  const marks = {
    date: today,
    mode: 'Onsite',
    records: [
      { traineeId: one, status: 'Present', arrivalTime: null },
      { traineeId: two, status: 'Late', arrivalTime: '09:10' },
      { traineeId: three, status: 'Absent', arrivalTime: null },
    ],
  }
  const saved = await call(`/cohorts/${cohortId}/attendance-days`, 'POST', marks, as(TRAINER))
  assert.equal(saved.status, 201)
  const { dayId } = ((await saved.json()) as { data: { dayId: number } }).data
  // Taking attendance the first time is not a correction
  assert.deepEqual(await logsFor('AttendanceDays', dayId), [])

  const corrected = {
    ...marks,
    mode: 'Remote',
    records: [
      { traineeId: one, status: 'Present', arrivalTime: null },
      { traineeId: two, status: 'Late', arrivalTime: '09:40' },
      { traineeId: three, status: 'Present', arrivalTime: null },
    ],
  }
  assert.equal((await call(`/attendance-days/${dayId}`, 'PUT', corrected, as(TRAINER))).status, 200)

  const logs = await logsFor('AttendanceDays', dayId)
  assert.deepEqual(logs, [
    { userId: TRAINER, action: 'attendance.correct', details: { from: 'Onsite', to: 'Remote' } },
    {
      userId: TRAINER,
      action: 'attendance.correct',
      details: { traineeId: two, from: 'Late at 09:10', to: 'Late at 09:40' },
    },
    {
      userId: TRAINER,
      action: 'attendance.correct',
      details: { traineeId: three, from: 'Absent', to: 'Present' },
    },
  ])
})

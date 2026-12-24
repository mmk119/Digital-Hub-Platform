import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { hash } from 'bcryptjs'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { withTransaction } from '../src/db/transaction'
import { traineeRepository as repository } from '../src/modules/trainees/traineeRepository'
import { listen } from './helpers'
import { newTrainee, upcoming } from './traineeFixtures'
import { removeFixture, traineeApi } from './traineeTestHelpers'

let api: ReturnType<typeof traineeApi>
let close: () => Promise<void>

before(async () => {
  const server = await listen(app)
  close = server.close
  api = traineeApi(server.baseUrl)
})

after(async () => {
  await close?.()
  await pool.end()
})

test('Create, search, update, drop and rejoin under the original user id', async (t) => {
  const input = newTrainee()
  t.after(() => removeFixture(input.email))
  const created = await api('POST', '', 1, 201, input)
  const id = created.data.userId
  assert.ok(Number.isInteger(id))
  assert.equal(created.data.rejoined, false)
  assert.equal(created.data.fullName, input.fullName)
  const path = '/' + id
  const update = path + '/enrollment'
  const search = '?search=' + encodeURIComponent(input.email.toUpperCase())
  const profile = await api('GET', path, 2, 200)
  assert.equal(profile.data.email, input.email)
  assert.equal(profile.data.enrollmentHistory[0].status, 'Enrolled')
  assert.equal('passwordHash' in profile.data, false)
  const conflict = await api('POST', '', 1, 409, { ...input, ...upcoming })
  assert.equal(conflict.error, 'This trainee is already in an active cohort.')
  await api('PATCH', update, 2, 200, { status: 'InTraining' })
  const filtered = await api('GET', search + '&cohortId=4', 4, 200)
  assert.equal(filtered.data.length, 1)
  assert.equal(filtered.data[0].status, 'InTraining')
  await api('PATCH', update, 1, 200, { status: 'Dropped' })
  const repeated = await api('POST', '', 1, 409, input)
  assert.equal(repeated.error, 'This trainee was already in this cohort.')
  const rejoined = await api('POST', '', 2, 201, {
    ...input,
    ...upcoming,
    fullName: 'A different name',
  })
  assert.equal(rejoined.data.userId, id)
  assert.equal(rejoined.data.rejoined, true)
  // The old account keeps its name, and the page shows that name
  assert.equal(rejoined.data.fullName, input.fullName)
  const rows = (await api('GET', search, 1, 200)).data
  assert.equal(rows.length, 1)
  assert.equal(rows[0].cohortId, 5)
  const history = (await api('GET', path, 1, 200)).data.enrollmentHistory
  assert.equal(history.length, 2)
  assert.equal(history[0].status, 'Enrolled')
  assert.equal(history[1].status, 'Dropped')
  const old = await api('GET', search + '&cohortId=4', 1, 200)
  assert.equal(old.data[0].status, 'Dropped')
  const scoped = (await api('GET', path, 4, 200)).data.enrollmentHistory
  assert.equal(scoped.length, 1)
  assert.equal(scoped[0].cohortId, 4)
  assert.deepEqual((await api('GET', search + '&cohortId=5', 4, 200)).data, [])
})

test('Trainer cannot access a trainee only in cohort 5 or change enrollment', async (t) => {
  const input = { ...newTrainee(), ...upcoming }
  t.after(() => removeFixture(input.email))
  const path = '/' + (await api('POST', '', 1, 201, input)).data.userId
  await api('GET', path, 4, 404)
  await api('GET', path, 3, 200)
  await api('POST', '', 3, 403, input)
  await api('PATCH', path + '/enrollment', 3, 403, { status: 'Dropped' })
  await api('GET', path, 12, 403)
  await api('GET', '', 12, 403)
  await api('PATCH', path + '/enrollment', 1, 200, { status: 'Graduated' })
  const row = (await api('GET', path, 1, 200)).data.enrollmentHistory[0]
  assert.equal(row.status, 'Graduated')
  assert.ok(row.leftAt >= input.joinedAt)
})

test('Reject closed or missing cohorts and dates outside the cohort', async (t) => {
  const input = newTrainee()
  t.after(() => removeFixture(input.email))
  const post = (change: object, code = 400) => api('POST', '', 1, code, { ...input, ...change })
  assert.equal((await post({ cohortId: 99999 }, 404)).error, 'Cohort not found.')
  assert.match((await post({ cohortId: 3, joinedAt: '2026-06-01' })).error, /closed/)
  for (const joinedAt of ['2026-10-14', '2027-02-13']) {
    assert.match((await post({ joinedAt })).error, /joining date/)
  }
  await post({ joinedAt: '2027-02-12' }, 201)
})

test('A duplicate email rolls back the user and profile inserted earlier', async (t) => {
  const { fullName, email, temporaryPassword } = newTrainee()
  t.after(() => removeFixture(email))
  const passwordHash = await hash(temporaryPassword, 4)
  let id: number | undefined
  await assert.rejects(
    withTransaction(async (client) => {
      id = await repository.createUser(client, fullName, email, passwordHash)
      await repository.createProfile(client, id)
      await repository.createUser(client, fullName, email, passwordHash)
    }),
    { code: '23505', constraint: 'users_email_key' },
  )
  assert.ok(id)
  const users = await pool.query('SELECT 1 FROM Users WHERE Email = $1', [email])
  const profiles = await pool.query('SELECT 1 FROM TraineeProfiles WHERE UserID = $1', [id])
  assert.equal(users.rowCount, 0)
  assert.equal(profiles.rowCount, 0)
})

test('An existing staff email stays attached to its original account', async () => {
  const query = 'SELECT UserID AS id, Email AS email, Role AS role FROM Users WHERE UserID = $1'
  const original = (await pool.query(query, [1])).rows[0]
  assert.equal(original.role, 'Director')
  const response = await api('POST', '', 1, 409, { ...newTrainee(), email: original.email })
  assert.equal(response.error, 'This email is already used.')
  assert.deepEqual((await pool.query(query, [1])).rows[0], original)
})

test('An upcoming enrollment can be dropped before its start date', async (t) => {
  const input = { ...newTrainee(), ...upcoming }
  t.after(() => removeFixture(input.email))
  const path = '/' + (await api('POST', '', 1, 201, input)).data.userId
  await api('PATCH', path + '/enrollment', 1, 200, { status: 'Dropped' })
  const row = (await api('GET', path, 1, 200)).data.enrollmentHistory[0]
  assert.equal(row.status, 'Dropped')
  assert.ok(row.leftAt >= input.joinedAt)
  await api('PATCH', path + '/enrollment', 1, 404, { status: 'InTraining' })
})

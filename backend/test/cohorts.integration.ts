// Needs the database: docker compose up -d, then npm run db:reset
import assert from 'node:assert/strict'
import { randomInt } from 'node:crypto'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'

// Seed people: 1 director, 2 admin, 3 Rim (Full stack lead), 4 trainer in cohorts 3 and 4,
// 6 and 8 trainers, 7 Shaghig (English lead in cohort 4), 9 employment officer, 12 trainee.
// Rim is never assigned here: other tests count her cohorts.
const DIRECTOR = 1
const ADMIN = 2
const RIM = 3
const TRAINER = 4
const AHMAD = 6
const SHAGHIG = 7
const SHAGHAPH = 8
const OFFICER = 9
const TRAINEE = 12
const FULL_STACK = 1
const MOBILE = 2
const ENGLISH = 3

let baseUrl: string
let close: () => Promise<void>

// Cohort numbers made here are random and far above the seed (1 to 5), and after() deletes them
const first = randomInt(1000, 9000)
const numbers = [first, first + 1, first + 2, first + 3, first + 4, first + 5]

before(async () => {
  ;({ baseUrl, close } = await listen(app))
})

after(async () => {
  // CohortStaff rows go with their cohort (ON DELETE CASCADE)
  await pool.query('DELETE FROM Cohorts WHERE CohortNumber = ANY($1)', [numbers])
  await close()
  await pool.end()
})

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

function cohortBody(cohortNumber: number, changes: object = {}) {
  return {
    cohortNumber,
    trackId: FULL_STACK,
    startDate: '2027-08-02',
    endDate: '2027-11-26',
    status: 'Upcoming',
    ...changes,
  }
}

async function createCohort(cohortNumber: number) {
  const response = await call('POST', '/cohorts', DIRECTOR, cohortBody(cohortNumber))
  assert.equal(response.status, 201, JSON.stringify(response.body))
  return response.body.data
}

test('The list computes trainees, the lead trainer and the average attendance', async () => {
  const { status, body } = await call('GET', '/cohorts', DIRECTOR)
  const byNumber = (n: number) =>
    body.data.find((c: { cohortNumber: number }) => c.cohortNumber === n)
  const four = byNumber(4)
  const five = byNumber(5)

  assert.equal(status, 200)
  assert.equal(four.status, 'InTraining')
  assert.ok(four.traineeCount > 0)
  assert.equal(four.leadTrainer, 'Rim Al Mahmoud')
  assert.equal(typeof four.averageAttendance, 'number')
  // One track per cohort, even though Mobile development and English are taught in it too
  assert.equal(four.trackId, FULL_STACK)
  assert.equal(four.trackName, 'Full stack')
  assert.equal('tracks' in four, false)

  // Cohort 5 is upcoming: no trainees and no attendance yet, but it has its lead
  assert.equal(five.traineeCount, 0)
  assert.equal(five.averageAttendance, null)
  assert.equal(five.leadTrainer, 'Rim Al Mahmoud')
})

test('Admin and trainers read; a trainer only sees their own cohorts', async () => {
  assert.equal((await call('GET', '/cohorts', ADMIN)).status, 200)

  const trainer = await call('GET', '/cohorts', TRAINER)
  assert.equal(trainer.status, 200)
  assert.deepEqual(
    trainer.body.data.map((c: { cohortNumber: number }) => c.cohortNumber),
    [4, 3],
  )

  assert.equal((await call('GET', '/cohorts/4', TRAINER)).status, 200)
  assert.equal((await call('GET', '/cohorts/1', TRAINER)).status, 404)
  assert.equal((await call('GET', '/cohorts', OFFICER)).status, 403)
  assert.equal((await call('GET', '/cohorts', TRAINEE)).status, 403)
  assert.equal((await call('GET', '/cohorts')).status, 401)
})

test('One cohort comes with its staff and trainees', async () => {
  const { status, body } = await call('GET', '/cohorts/4', DIRECTOR)
  const rim = body.data.staff.find((member: { userId: number }) => member.userId === 3)
  const jeneen = body.data.trainees.find((trainee: { userId: number }) => trainee.userId === 12)

  assert.equal(status, 200)
  assert.equal(body.data.staff[0].trackName, 'Full stack')
  assert.equal(rim.position, 'Lead')
  assert.equal(jeneen.fullName, 'Jeneen Abou Laila')
  assert.equal(body.data.trainees.length, body.data.traineeCount)
  assert.equal((await call('GET', '/cohorts/999999', DIRECTOR)).status, 404)
  assert.equal((await call('GET', '/cohorts/abc', DIRECTOR)).status, 400)
})

test('Only the director creates and changes cohorts', async () => {
  assert.equal((await call('POST', '/cohorts', ADMIN, cohortBody(numbers[0]))).status, 403)
  assert.equal((await call('POST', '/cohorts', TRAINER, cohortBody(numbers[0]))).status, 403)

  const cohort = await createCohort(numbers[0])
  assert.equal(cohort.cohortNumber, numbers[0])
  assert.equal(cohort.status, 'Upcoming')
  assert.equal(cohort.traineeCount, 0)
  assert.equal(cohort.leadTrainer, null)
  assert.deepEqual(cohort.staff, [])
  assert.deepEqual(cohort.trainees, [])

  const path = `/cohorts/${cohort.cohortId}`
  const changed = await call(
    'PUT',
    path,
    DIRECTOR,
    cohortBody(numbers[0], { status: 'InTraining' }),
  )
  assert.equal(changed.status, 200)
  assert.equal(changed.body.data.status, 'InTraining')

  assert.equal((await call('PUT', path, ADMIN, cohortBody(numbers[0]))).status, 403)
  assert.equal((await call('PUT', '/cohorts/999999', DIRECTOR, cohortBody(numbers[0]))).status, 404)
})

test('The end date must be after the start date, in Zod and in the database', async () => {
  const sameDay = cohortBody(numbers[1], { endDate: '2027-08-02' })
  const created = await call('POST', '/cohorts', DIRECTOR, sameDay)

  assert.equal(created.status, 400)
  assert.deepEqual(created.body.details, [
    { field: 'endDate', message: 'The end date must be after the start date.' },
  ])

  const cohort = await createCohort(numbers[1])
  const before = cohortBody(numbers[1], { endDate: '2027-07-01' })
  assert.equal((await call('PUT', `/cohorts/${cohort.cohortId}`, DIRECTOR, before)).status, 400)

  // The CHECK constraint stops a bad row even if the API is skipped
  await assert.rejects(
    pool.query('UPDATE Cohorts SET EndDate = StartDate WHERE CohortID = $1', [cohort.cohortId]),
    { constraint: 'chk_cohort_dates' },
  )
})

test('A cohort number can only be used once', async () => {
  const response = await call('POST', '/cohorts', DIRECTOR, cohortBody(4))

  assert.equal(response.status, 409)
  assert.equal(response.body.error, 'A cohort with this number already exists.')
})

test('Assign and remove staff; the same person twice on a track is 409', async () => {
  const cohort = await createCohort(numbers[2])
  const staffPath = `/cohorts/${cohort.cohortId}/staff`
  const lead = { userId: AHMAD, trackId: FULL_STACK, position: 'Lead' }

  assert.equal((await call('POST', staffPath, ADMIN, lead)).status, 403)

  const assigned = await call('POST', staffPath, DIRECTOR, lead)
  assert.equal(assigned.status, 201)
  assert.equal(assigned.body.data.leadTrainer, 'Ahmad Khalaf')

  const twice = await call('POST', staffPath, DIRECTOR, { ...lead, position: 'Assistant' })
  assert.equal(twice.status, 409)
  assert.equal(twice.body.error, 'This person is already assigned to this cohort and track.')

  // One Lead per track
  const secondLead = await call('POST', staffPath, DIRECTOR, { ...lead, userId: SHAGHAPH })
  assert.equal(secondLead.status, 409)

  // Only active trainers teach, on a track and cohort that exist
  const officer = { ...lead, userId: OFFICER, position: 'Instructor' }
  assert.equal((await call('POST', staffPath, DIRECTOR, officer)).status, 400)
  const noTrack = { ...lead, userId: SHAGHAPH, trackId: 999, position: 'Instructor' }
  assert.equal((await call('POST', staffPath, DIRECTOR, noTrack)).status, 404)
  const noCohort = { ...lead, userId: SHAGHAPH, position: 'Instructor' }
  assert.equal((await call('POST', '/cohorts/999999/staff', DIRECTOR, noCohort)).status, 404)

  const cohortStaffId = assigned.body.data.staff[0].cohortStaffId
  const removed = await call('DELETE', `${staffPath}/${cohortStaffId}`, DIRECTOR)
  assert.equal(removed.status, 200)
  assert.deepEqual(removed.body.data.staff, [])
  assert.equal(removed.body.data.leadTrainer, null)
  assert.equal((await call('DELETE', `${staffPath}/${cohortStaffId}`, DIRECTOR)).status, 404)
})

test('GET /api/tracks says which tracks a cohort can have', async () => {
  const { status, body } = await call('GET', '/tracks', TRAINEE)

  assert.equal(status, 200)
  assert.deepEqual(
    body.data.map((track: { trackName: string; isCohortTrack: boolean }) => [
      track.trackName,
      track.isCohortTrack,
    ]),
    [
      ['Full stack', true],
      ['Mobile development', true],
      ['English', false],
      ['Life skills', false],
    ],
  )
})

test('A cohort gets one cohort track: Full stack or Mobile development, never a subject', async () => {
  const mobile = await call(
    'POST',
    '/cohorts',
    DIRECTOR,
    cohortBody(numbers[3], { trackId: MOBILE }),
  )
  assert.equal(mobile.status, 201)
  assert.equal(mobile.body.data.trackId, MOBILE)
  assert.equal(mobile.body.data.trackName, 'Mobile development')

  const english = await call(
    'POST',
    '/cohorts',
    DIRECTOR,
    cohortBody(numbers[4], { trackId: ENGLISH }),
  )
  assert.equal(english.status, 400)
  assert.deepEqual(english.body.details, [
    { field: 'trackId', message: 'Pick a cohort track: Full stack or Mobile development.' },
  ])

  const unknown = await call('POST', '/cohorts', DIRECTOR, cohortBody(numbers[4], { trackId: 999 }))
  assert.equal(unknown.status, 404)
  assert.equal(unknown.body.error, 'Track not found.')

  const { trackId: _trackId, ...noTrack } = cohortBody(numbers[4])
  const missing = await call('POST', '/cohorts', DIRECTOR, noTrack)
  assert.equal(missing.status, 400)
  assert.equal(missing.body.details[0].field, 'trackId')

  // The list filters by track
  const listed = await call('GET', `/cohorts?trackId=${MOBILE}`, DIRECTOR)
  assert.equal(listed.status, 200)
  assert.deepEqual(
    listed.body.data.map((c: { cohortNumber: number }) => c.cohortNumber),
    [numbers[3]],
  )
  assert.equal((await call('GET', '/cohorts?trackId=abc', DIRECTOR)).status, 400)
})

test("A cohort's track can change only while it has no trainees", async () => {
  const empty = await call('POST', '/cohorts', DIRECTOR, cohortBody(numbers[4]))
  assert.equal(empty.status, 201)

  const changed = await call(
    'PUT',
    `/cohorts/${empty.body.data.cohortId}`,
    DIRECTOR,
    cohortBody(numbers[4], { trackId: MOBILE }),
  )
  assert.equal(changed.status, 200)
  assert.equal(changed.body.data.trackName, 'Mobile development')

  // Cohort 4 has trainees: its other fields could change, but not its track
  const four = (await call('GET', '/cohorts/4', DIRECTOR)).body.data
  const sameFour = {
    cohortNumber: four.cohortNumber,
    startDate: four.startDate,
    endDate: four.endDate,
    status: four.status,
  }
  const refused = await call('PUT', '/cohorts/4', DIRECTOR, { ...sameFour, trackId: MOBILE })
  assert.equal(refused.status, 409)
  assert.equal(refused.body.error, "This cohort already has trainees, so its track can't change.")

  const kept = await call('PUT', '/cohorts/4', DIRECTOR, { ...sameFour, trackId: FULL_STACK })
  assert.equal(kept.status, 200)
  assert.equal(kept.body.data.trackName, 'Full stack')
})

test("Only the Lead on the cohort's own track is its lead trainer", async () => {
  // Shaghig leads English in cohort 4, which is a Full stack cohort
  const four = (await call('GET', '/cohorts/4', DIRECTOR)).body.data
  assert.equal(four.leadTrainer, 'Rim Al Mahmoud')

  const shaghig = await call('GET', '/auth/me', SHAGHIG)
  assert.equal(shaghig.status, 200)
  assert.equal(shaghig.body.data.isLead, false)
  assert.equal((await call('GET', '/hiring-requests', SHAGHIG)).status, 403)

  const rim = await call('GET', '/auth/me', RIM)
  assert.equal(rim.body.data.isLead, true)
  assert.equal((await call('GET', '/hiring-requests', RIM)).status, 200)

  // A Lead of English in a new cohort doesn't make it have a lead trainer
  const cohort = await createCohort(numbers[5])
  const englishLead = { userId: SHAGHAPH, trackId: ENGLISH, position: 'Lead' }
  const assigned = await call('POST', `/cohorts/${cohort.cohortId}/staff`, DIRECTOR, englishLead)
  assert.equal(assigned.status, 201)
  assert.equal(assigned.body.data.leadTrainer, null)
})

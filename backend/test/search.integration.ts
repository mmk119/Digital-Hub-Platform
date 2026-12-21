// Needs the database: docker compose up -d, then npm run db:reset
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'

// Seed people: 1 Joseph (director), 2 Razan (admin), 3 Rim (Full stack lead in cohorts 1 to 5),
// 4 Mohammad Dawi (trainer in cohorts 3 and 4, not lead), 7 Shaghig (English lead),
// 9 Mona (employment officer), 12 Jeneen (trainee). Bilal Odeh is 24, in cohort 4.
const DIRECTOR = 1
const ADMIN = 2
const RIM = 3
const DAWI = 4
const SHAGHIG = 7
const OFFICER = 9
const TRAINEE = 12

interface Results {
  trainees: {
    traineeId: number
    fullName: string
    cohortNumber: number | null
    trackName: string
  }[]
  cohorts: { cohortId: number; cohortNumber: number; trackName: string; status: string }[]
  companies: { companyId: number; companyName: string; field: string | null }[]
  hiringRequests: { requestId: number; roleTitle: string; companyName: string; status: string }[]
}

let baseUrl: string
let close: () => Promise<void>

before(async () => {
  ;({ baseUrl, close } = await listen(app))
})

after(async () => {
  await close()
  await pool.end()
})

function call(query: string, userId: number | null) {
  return fetch(`${baseUrl}/api/search${query}`, {
    headers: userId ? { 'X-Dev-User-Id': String(userId) } : {},
  })
}

async function search(text: string, userId: number): Promise<Results> {
  const response = await call(`?q=${encodeURIComponent(text)}`, userId)
  assert.equal(response.status, 200)
  return ((await response.json()) as { data: Results }).data
}

test('The director finds Bilal Odeh with "bil", with his cohort and track', async () => {
  const found = await search('bil', DIRECTOR)
  const bilal = found.trainees[0]
  assert.equal(bilal.traineeId, 24)
  assert.equal(bilal.fullName, 'Bilal Odeh')
  // Another test file can put Bilal in a test cohort for a moment, so only the shape is checked
  assert.equal(typeof bilal.cohortNumber, 'number')
  assert.equal(bilal.trackName, 'Full stack')

  // By email too, and an exact name comes first
  const byEmail = await search('bilal.odeh@', DIRECTOR)
  assert.equal(byEmail.trainees[0].traineeId, 24)
  const exact = await search('Bilal Odeh', DIRECTOR)
  assert.equal(exact.trainees[0].traineeId, 24)
})

test('"phoe" finds Phoenician Pay and its hiring request', async () => {
  const found = await search('phoe', DIRECTOR)
  assert.deepEqual(found.companies, [
    { companyId: 3, companyName: 'Phoenician Pay', field: 'Fintech' },
  ])
  assert.ok(
    found.hiringRequests.some((r) => r.requestId === 2 && r.companyName === 'Phoenician Pay'),
  )
  assert.deepEqual(found.trainees, [])
  assert.deepEqual(found.cohorts, [])
})

test('Cohorts are found by "4", "cohort 4" or the start of the track name', async () => {
  for (const text of ['4', 'cohort 4', 'Cohort 4']) {
    const found = await search(text, DIRECTOR)
    assert.equal(found.cohorts[0].cohortNumber, 4, text)
    assert.equal(found.cohorts[0].trackName, 'Full stack')
  }

  const byTrack = await search('full', DIRECTOR)
  assert.ok(byTrack.cohorts.length > 0 && byTrack.cohorts.length <= 5)
  assert.ok(byTrack.cohorts.every((c) => c.trackName === 'Full stack'))

  // "bil" is inside "Mobile" but not at its start
  const inside = await search('bil', DIRECTOR)
  assert.deepEqual(inside.cohorts, [])
})

test('Each group has at most 5 results', async () => {
  const found = await search('an', DIRECTOR)
  assert.equal(found.trainees.length, 5)
  for (const group of Object.values(found)) {
    assert.ok(group.length <= 5)
  }
})

test('% and _ are searched as text, so they find nothing here', async () => {
  for (const text of ['%%', '__', '%_']) {
    const found = await search(text, DIRECTOR)
    assert.deepEqual(found, { trainees: [], cohorts: [], companies: [], hiringRequests: [] }, text)
  }
})

test('The admin finds trainees, cohorts and companies, but no hiring requests', async () => {
  const found = await search('phoe', ADMIN)
  assert.equal(found.companies.length, 1)
  assert.deepEqual(found.hiringRequests, [])
  assert.equal((await search('bil', ADMIN)).trainees[0].traineeId, 24)
})

test('A trainer only finds trainees and cohorts of their own cohorts', async () => {
  // A trainee who was only ever in cohorts Mohammad Dawi doesn't teach
  const other = await pool.query<{ id: number; name: string }>(
    `SELECT u.UserID AS id, u.FullName AS name
     FROM Users u
     WHERE u.Role = 'Trainee' AND u.UserID <= 49
       AND EXISTS (SELECT 1 FROM Enrollments e WHERE e.TraineeID = u.UserID)
       AND NOT EXISTS (
         SELECT 1 FROM Enrollments e JOIN CohortStaff s ON s.CohortID = e.CohortID
         WHERE e.TraineeID = u.UserID AND s.UserID = $1)
     ORDER BY u.UserID LIMIT 1`,
    [DAWI],
  )
  const { id, name } = other.rows[0]

  assert.ok((await search(name, DIRECTOR)).trainees.some((t) => t.traineeId === id))
  assert.ok(!(await search(name, DAWI)).trainees.some((t) => t.traineeId === id))
  assert.equal((await search('bil', DAWI)).trainees[0].traineeId, 24)

  const cohorts = await search('full', DAWI)
  assert.deepEqual(cohorts.cohorts.map((c) => c.cohortNumber).sort(), [3, 4])
  assert.deepEqual((await search('cohort 1', DAWI)).cohorts, [])

  // Not a lead trainer: no hiring requests, and never companies
  const jobs = await search('junior', DAWI)
  assert.deepEqual(jobs.hiringRequests, [])
  assert.deepEqual((await search('phoe', DAWI)).companies, [])
})

test('Only the lead trainer of a cohort track finds hiring requests', async () => {
  assert.ok((await search('junior', RIM)).hiringRequests.length > 0)
  // Shaghig leads English, which is a subject, not the cohort's track
  assert.deepEqual((await search('junior', SHAGHIG)).hiringRequests, [])
})

test('The employment officer finds companies and hiring requests, but no trainees or cohorts', async () => {
  const found = await search('phoe', OFFICER)
  assert.equal(found.companies.length, 1)
  assert.ok(found.hiringRequests.length > 0)
  assert.deepEqual((await search('bil', OFFICER)).trainees, [])
  assert.deepEqual((await search('cohort 4', OFFICER)).cohorts, [])
})

test('Bad search text gives 400, a trainee 403 and nobody signed in 401', async () => {
  for (const query of ['?q=a', '', '?q=' + 'x'.repeat(101), '?q=bil&page=2', '?q=a&q=b']) {
    const response = await call(query, DIRECTOR)
    assert.equal(response.status, 400, query)
    const body = (await response.json()) as { error: string }
    assert.equal(body.error, 'Validation failed.')
  }

  assert.equal((await call('?q=bil', TRAINEE)).status, 403)
  assert.equal((await call('?q=bil', null)).status, 401)
})

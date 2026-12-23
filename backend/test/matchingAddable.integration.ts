// SCRUM-102: the "All trainees" panel filters the trainees the lead can add to a request.
// Needs the database: docker compose up -d, then npm run db:reset
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'

// Seed people: 1 director, 3 Rim (Full stack lead), 4 trainer (not lead), 9 employment officer
const DIRECTOR = 1
const RIM = 3
const TRAINER = 4
const OFFICER = 9

interface Trainee {
  traineeId: number
  fullName: string
  cohortId: number
  cohortNumber: number | null
  group: 'A' | 'B' | 'C'
  attendanceRate: number | null
  skills: string[]
  jdSkills: string[]
}

interface Answer {
  trainees: Trainee[]
  total: number
  matchable: number
  cohorts: { cohortId: number; cohortNumber: number | null; trainees: number }[]
}

let baseUrl: string
let close: () => Promise<void>
let requestId: number
let cohort4: number

before(async () => {
  ;({ baseUrl, close } = await listen(app))
  // Our own Open request, with nobody on it, so every matchable trainee can be listed
  const created = await pool.query<{ id: number }>(
    `INSERT INTO HiringRequests (CompanyID, RoleTitle, DevelopersNeeded, JdFilePath, JdText, Status, CreatedBy)
     VALUES (8, 'Frontend developer', 2, 'uploads/jds/matching-addable-test.pdf',
             'Frontend developer. React and TypeScript.', 'Open', 9)
     RETURNING HiringRequestID AS id`,
  )
  requestId = created.rows[0].id
  const cohort = await pool.query<{ id: number }>(
    'SELECT CohortID AS id FROM Cohorts WHERE CohortNumber = 4',
  )
  cohort4 = cohort.rows[0].id
})

after(async () => {
  await pool.query('DELETE FROM HiringRequests WHERE HiringRequestID = $1', [requestId])
  await close()
  await pool.end()
})

async function find(query: string, asUser = RIM) {
  const response = await fetch(`${baseUrl}/api/hiring-requests/${requestId}/trainees${query}`, {
    headers: { 'X-Dev-User-Id': String(asUser) },
  })
  return { status: response.status, body: (await response.json()) as any }
}

async function all(query = ''): Promise<Answer> {
  const { status, body } = await find(`?limit=200${query}`)
  assert.equal(status, 200, JSON.stringify(body))
  return body.data
}

test('The panel gets everyone with limit, and the cohorts they come from', async () => {
  const everyone = await all()
  assert.ok(everyone.total > 20, 'the seed has more than 20 matchable trainees')
  assert.equal(everyone.trainees.length, everyone.total)
  assert.equal(everyone.matchable, everyone.total)

  // The add box still gets the short list
  const { body } = await find('')
  assert.equal(body.data.trainees.length, 20)
  assert.equal(body.data.total, everyone.total)

  // One choice per cohort, newest first, counting all its matchable trainees
  const counted = everyone.cohorts.reduce((sum, cohort) => sum + cohort.trainees, 0)
  assert.equal(counted, everyone.matchable)
  const numbers = everyone.cohorts.map((cohort) => cohort.cohortNumber ?? 0)
  assert.deepEqual(
    numbers,
    [...numbers].sort((a, b) => b - a),
  )
  const four = everyone.cohorts.find((cohort) => cohort.cohortId === cohort4)
  assert.equal(
    four?.trainees,
    everyone.trainees.filter((trainee) => trainee.cohortId === cohort4).length,
  )
})

test('Each filter keeps only the trainees that pass it', async () => {
  const everyone = await all()

  const fromCohort4 = await all(`&cohortId=${cohort4}`)
  assert.ok(fromCohort4.total > 0)
  assert.ok(fromCohort4.trainees.every((trainee) => trainee.cohortNumber === 4))
  // The cohort choices don't shrink with the filters
  assert.deepEqual(fromCohort4.cohorts, everyone.cohorts)
  assert.equal(fromCohort4.matchable, everyone.matchable)

  const react = await all('&skill=react')
  assert.ok(react.total > 0)
  assert.ok(
    react.trainees.every((trainee) =>
      trainee.skills.some((skill) => skill.toLowerCase().includes('react')),
    ),
  )

  const eighty = await all('&minAttendance=80')
  assert.ok(eighty.total > 0)
  // Trainees with no days yet can't show they reach 80%, so they are left out
  assert.ok(
    eighty.trainees.every(
      (trainee) => trainee.attendanceRate !== null && trainee.attendanceRate >= 80,
    ),
  )
  assert.ok(eighty.total < everyone.total)

  // A minimum with decimals (Settings can hold 80.5) is used as it is, never rounded up
  const someone = everyone.trainees.find(
    (trainee) => trainee.attendanceRate !== null && trainee.attendanceRate < 100,
  )!
  const rate = someone.attendanceRate!
  const atRate = await all(`&minAttendance=${rate}`)
  assert.ok(atRate.trainees.some((trainee) => trainee.traineeId === someone.traineeId))
  const justAbove = await all(`&minAttendance=${(rate + 0.05).toFixed(2)}`)
  assert.ok(justAbove.trainees.every((trainee) => trainee.traineeId !== someone.traineeId))
  assert.ok(justAbove.trainees.every((trainee) => trainee.attendanceRate! >= rate + 0.05))

  const neverSent = await all('&neverSent=true')
  assert.ok(neverSent.total > 0)
  assert.ok(neverSent.trainees.every((trainee) => trainee.group === 'A'))

  // false is no filter
  assert.equal((await all('&neverSent=false')).total, everyone.total)
})

test('Filters add up: cohort 4, React, 80% and never sent together', async () => {
  const combined = await all(`&cohortId=${cohort4}&skill=react&minAttendance=80&neverSent=true`)
  for (const trainee of combined.trainees) {
    assert.equal(trainee.cohortNumber, 4)
    assert.ok(trainee.skills.some((skill) => skill.toLowerCase().includes('react')))
    assert.ok(trainee.attendanceRate !== null && trainee.attendanceRate >= 80)
    assert.equal(trainee.group, 'A')
  }
  assert.ok(combined.total <= (await all(`&cohortId=${cohort4}`)).total)
  assert.ok(combined.total <= (await all('&skill=react')).total)

  // Still ranked like the AI: never sent first, then the most JD skills
  const order = { A: 0, B: 1, C: 2 }
  const everyone = await all()
  const groups = everyone.trainees.map((trainee) => order[trainee.group])
  assert.deepEqual(
    groups,
    [...groups].sort((a, b) => a - b),
  )
})

test('Blank filters are no filters, and search still finds by name', async () => {
  const everyone = await all()
  assert.equal((await all('&skill=&search=%20')).total, everyone.total)

  const jeneen = await all('&search=jeneen')
  assert.deepEqual(
    jeneen.trainees.map((trainee) => trainee.fullName),
    ['Jeneen Abou Laila'],
  )
  // Text is text: % and _ find nothing
  assert.equal((await all('&search=%25')).total, 0)
  assert.equal((await all('&skill=_')).total, 0)
})

test('Bad filter values give 400 on the field', async () => {
  const bad: [string, string][] = [
    ['?cohortId=abc', 'cohortId'],
    ['?cohortId=0', 'cohortId'],
    ['?cohortId=4.5', 'cohortId'],
    [`?cohortId=${cohort4}&cohortId=1`, 'cohortId'],
    ['?minAttendance=101', 'minAttendance'],
    ['?minAttendance=-1', 'minAttendance'],
    ['?minAttendance=8.55555', 'minAttendance'],
    ['?minAttendance=1e2', 'minAttendance'],
    ['?minAttendance=100.5', 'minAttendance'],
    ['?neverSent=yes', 'neverSent'],
    ['?limit=0', 'limit'],
    ['?limit=201', 'limit'],
    [`?skill=${'a'.repeat(51)}`, 'skill'],
  ]

  for (const [query, field] of bad) {
    const { status, body } = await find(query)
    assert.equal(status, 400, query)
    assert.equal(body.details[0].field, field, query)
  }

  // An unknown cohort is a valid filter that finds nobody
  const none = await all('&cohortId=99999999')
  assert.equal(none.total, 0)
})

test('Only the director and a lead trainer can browse the panel', async () => {
  assert.equal((await find('?limit=200', DIRECTOR)).status, 200)
  for (const user of [TRAINER, OFFICER]) {
    assert.equal((await find('?limit=200', user)).status, 403, `as ${user}`)
  }
})

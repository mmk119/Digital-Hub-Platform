// SCRUM-103 on real PostgreSQL: the trainees list with its rates, matching status and filters.
// The status and rate tests add every row they need inside one transaction that is rolled back,
// so nothing is saved and the other test files never see them. The API tests only check rules
// that stay true while other test files change the seed at the same time.
import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import type { PoolClient } from 'pg'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { traineeRepository as trainees } from '../src/modules/trainees/traineeRepository'
import type { ListTraineesQuery } from '../src/modules/trainees/traineeSchema'
import { listen } from './helpers'

const JOSEPH = 1 // director
const RAZAN = 2 // admin
const DAWI = 4 // trainer of cohorts 3 and 4
const MONA = 9 // employment officer
const JENEEN = 12 // trainee

let baseUrl: string
let close: () => Promise<void>

before(async () => {
  ;({ baseUrl, close } = await listen(app))
})

after(async () => {
  await close()
  await pool.end()
})

// Runs the test's work in a transaction that is always rolled back
async function rolledBack(work: (db: PoolClient) => Promise<void>) {
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    await work(db)
  } finally {
    await db.query('ROLLBACK')
    db.release()
  }
}

// The rows the tests build on: a director, a company, a cohort and its trainees
async function setup(db: PoolClient) {
  const id = async (text: string, values: unknown[]) =>
    ((await db.query<{ id: number }>(text, values)).rows[0] as { id: number }).id

  const user = (fullName: string, role = 'Trainee') =>
    id(
      `INSERT INTO Users (FullName, Email, PasswordHash, Role)
       VALUES ($1, $2, 'not a real hash', $3) RETURNING UserID AS id`,
      [fullName, `list-${randomUUID()}@example.test`, role],
    )

  const director = await user('List Director', 'Director')
  const cohortId = await id(
    `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
     VALUES ($1, 1, '2026-01-05', '2099-12-31', 'InTraining') RETURNING CohortID AS id`,
    [randomInt(1_000_000, 2_000_000_000)],
  )

  const company = async (name: string) => {
    const companyName = `${name} ${randomUUID().slice(0, 8)}`
    await db.query(
      `INSERT INTO Companies (CompanyName, ContactName, CreatedBy) VALUES ($1, 'Someone', $2)`,
      [companyName, director],
    )
    return companyName
  }

  const request = async (companyName: string, status: string) =>
    id(
      `INSERT INTO HiringRequests
         (CompanyID, RoleTitle, DevelopersNeeded, JdText, Status, CreatedBy)
       VALUES ((SELECT CompanyID FROM Companies WHERE CompanyName = $1), 'Developer', 1,
               'A job description for the list tests.', $2, $3)
       RETURNING HiringRequestID AS id`,
      [companyName, status, director],
    )

  return {
    cohortId,
    company,
    request,

    async trainee(fullName: string, joinedAt = '2026-01-05') {
      const traineeId = await user(fullName)
      await db.query(
        `INSERT INTO Enrollments (TraineeID, CohortID, Status, JoinedAt)
         VALUES ($1, $2, 'InTraining', $3)`,
        [traineeId, cohortId, joinedAt],
      )
      return traineeId
    },

    // A match in the status asked for, with the times its CHECKs need
    async match(requestId: number, traineeId: number, status: string, answeredAt = 'now()') {
      const sent = status === 'Suggested' || status === 'Removed' ? 'NULL' : 'now()'
      const answered = status === 'Accepted' || status === 'NotAccepted' ? answeredAt : 'NULL'
      return id(
        `INSERT INTO Matches (HiringRequestID, TraineeID, Source, AddedBy, Status, SentAt, AnsweredAt)
         VALUES ($1, $2, 'Lead', $3, $4, ${sent}, ${answered}) RETURNING MatchID AS id`,
        [requestId, traineeId, director, status],
      )
    },

    async placement(matchId: number, outcome: string) {
      const end = outcome === 'NotKept' || outcome === 'Left' ? "'2026-11-30'" : 'NULL'
      await db.query(
        `INSERT INTO Placements (MatchID, StartDate, EndDate, Outcome)
         VALUES ($1, '2026-06-01', ${end}, $2)`,
        [matchId, outcome],
      )
    },

    // An attendance day in the cohort with a mark for each trainee given
    async day(date: string, marks: [traineeId: number, status: string][]) {
      const dayId = await id(
        `INSERT INTO AttendanceDays (CohortID, AttendanceDate, TakenBy)
         VALUES ($1, $2, $3) RETURNING AttendanceDayID AS id`,
        [cohortId, date, director],
      )
      for (const [traineeId, status] of marks) {
        await db.query(
          `INSERT INTO AttendanceRecords (AttendanceDayID, TraineeID, Status, ArrivalTime)
           VALUES ($1, $2, $3, $4)`,
          [dayId, traineeId, status, status === 'Late' ? '10:30' : null],
        )
      }
    },

    // The fixture cohort only, so the seed never gets in the way
    async list(query: ListTraineesQuery = {}) {
      return trainees.findTrainees({ ...query, cohortId }, null, db)
    },
  }
}

test('Each matching status, with the company only for the last four', async () => {
  await rolledBack(async (db) => {
    const s = await setup(db)
    const cedar = await s.company('Cedar')
    const matching = await s.request(cedar, 'Matching')
    const cancelled = await s.request(cedar, 'Cancelled')
    const sent = await s.request(cedar, 'Sent')
    const closed = await s.request(cedar, 'Closed')

    const never = await s.trainee('Never Sent')
    const onList = await s.trainee('On A List')
    await s.match(matching, onList, 'Suggested')
    const oldList = await s.trainee('Old Cancelled List')
    await s.match(cancelled, oldList, 'Suggested')
    const removed = await s.trainee('Removed Only')
    await s.match(matching, removed, 'Removed')
    const waiting = await s.trainee('Waiting Answer')
    await s.match(sent, waiting, 'Sent')
    const refused = await s.trainee('Not Accepted')
    await s.match(closed, refused, 'NotAccepted')

    const outcomes = { Working: 'InInternship', Kept: 'Kept', NotKept: 'NotKept', Left: 'Left' }
    const placed: Record<string, number> = {}
    for (const [name, outcome] of Object.entries(outcomes)) {
      placed[name] = await s.trainee(`Placed ${name}`)
      await s.placement(await s.match(closed, placed[name], 'Accepted'), outcome)
    }

    const rows = new Map((await s.list()).map((row) => [row.userId, row]))
    const check = (traineeId: number, matchingStatus: string, company: string | null) => {
      const row = rows.get(traineeId)!
      assert.deepEqual(
        { matchingStatus: row.matchingStatus, company: row.company },
        { matchingStatus, company },
        row.fullName,
      )
    }

    check(never, 'NeverSent', null)
    check(onList, 'OnList', null)
    // A list on a cancelled request, or a removal, never reached a company
    check(oldList, 'NeverSent', null)
    check(removed, 'NeverSent', null)
    check(waiting, 'Waiting', null)
    check(refused, 'NotAccepted', cedar)
    // Kept still works there, like In internship
    check(placed.Working, 'Working', cedar)
    check(placed.Kept, 'Working', cedar)
    check(placed.NotKept, 'NotKept', cedar)
    check(placed.Left, 'Left', cedar)
  })
})

test('The most important status wins, and the company is the right one', async () => {
  await rolledBack(async (db) => {
    const s = await setup(db)
    const cedar = await s.company('Cedar')
    const olive = await s.company('Olive')
    const cedarClosed = await s.request(cedar, 'Closed')
    const oliveClosed = await s.request(olive, 'Closed')
    const oliveSent = await s.request(olive, 'Sent')
    const oliveMatching = await s.request(olive, 'Matching')

    // Refused once, now waiting for another company: waiting, with no company yet
    const thenSent = await s.trainee('Refused Then Sent')
    await s.match(cedarClosed, thenSent, 'NotAccepted')
    await s.match(oliveSent, thenSent, 'Sent')

    // Refused once, now on a new list: on a list
    const thenListed = await s.trainee('Refused Then Listed')
    await s.match(cedarClosed, thenListed, 'NotAccepted')
    await s.match(oliveMatching, thenListed, 'Suggested')

    // Refused twice: the company that answered last
    const twice = await s.trainee('Refused Twice')
    await s.match(cedarClosed, twice, 'NotAccepted', "now() - interval '2 days'")
    await s.match(oliveClosed, twice, 'NotAccepted', "now() - interval '1 day'")

    // Refused by one, placed by the other: the placement wins, with its own company
    const placed = await s.trainee('Refused Then Placed')
    await s.match(cedarClosed, placed, 'NotAccepted')
    await s.placement(await s.match(oliveClosed, placed, 'Accepted'), 'InInternship')

    const rows = new Map((await s.list()).map((row) => [row.userId, row]))
    const of = (traineeId: number) => {
      const row = rows.get(traineeId)!
      return [row.matchingStatus, row.company]
    }

    assert.deepEqual(of(thenSent), ['Waiting', null])
    assert.deepEqual(of(thenListed), ['OnList', null])
    assert.deepEqual(of(twice), ['NotAccepted', olive])
    assert.deepEqual(of(placed), ['Working', olive])
  })
})

test('Rates: a missing mark counts as absent, the absence rate leaves excused out', async () => {
  await rolledBack(async (db) => {
    const s = await setup(db)
    const mixed = await s.trainee('Mixed Days')
    const always = await s.trainee('Always Here')
    const newcomer = await s.trainee('Joined Later', '2026-12-01')
    const excusedOnly = await s.trainee('Only Excused')

    // Mixed: Present, Late, Excused, Absent and one day with no mark at all
    await s.day('2026-11-02', [
      [mixed, 'Present'],
      [always, 'Present'],
      [excusedOnly, 'Excused'],
    ])
    await s.day('2026-11-03', [
      [mixed, 'Late'],
      [always, 'Present'],
      [excusedOnly, 'Excused'],
    ])
    await s.day('2026-11-04', [
      [mixed, 'Excused'],
      [always, 'Late'],
      [excusedOnly, 'Excused'],
    ])
    await s.day('2026-11-05', [
      [mixed, 'Absent'],
      [always, 'Present'],
      [excusedOnly, 'Excused'],
    ])
    await s.day('2026-11-06', [
      [always, 'Present'],
      [excusedOnly, 'Excused'],
    ])

    const rows = new Map((await s.list()).map((row) => [row.userId, row]))
    const rates = (traineeId: number) => {
      const row = rows.get(traineeId)!
      return [row.attendanceRate, row.absenceRate, row.belowMinimum]
    }

    // The excused day is left out of both (SCRUM-104): Present and Late are 2 of the 4 days that
    // count, Absent and the missing mark the other 2, so the two always add up to 100
    assert.deepEqual(rates(mixed), [50, 50, true])
    assert.deepEqual(rates(always), [100, 0, false])
    // No days while enrolled: no rate, and so never under the minimum
    assert.deepEqual(rates(newcomer), [null, null, false])
    // Only excused days: no day counts, so no rate at all, and never under the minimum
    assert.deepEqual(rates(excusedOnly), [null, null, false])

    // The minimum comes from Settings, and the page gets the same number the flags use
    assert.equal(await trainees.findMinRate(db), 80)
    await db.query(
      "UPDATE Settings SET SettingValue = '30' WHERE SettingKey = 'min_attendance_rate'",
    )
    assert.equal(await trainees.findMinRate(db), 30)
    const lower = new Map((await s.list()).map((row) => [row.userId, row]))
    assert.equal(lower.get(mixed)!.belowMinimum, false)
    assert.equal(lower.get(excusedOnly)!.belowMinimum, false)

    // Without the setting, the minimum is 80
    await db.query("DELETE FROM Settings WHERE SettingKey = 'min_attendance_rate'")
    assert.equal(await trainees.findMinRate(db), 80)
    const fallback = new Map((await s.list()).map((row) => [row.userId, row]))
    assert.equal(fallback.get(mixed)!.belowMinimum, true)
  })
})

test('Filters: under the minimum, a matching status and working, alone and together', async () => {
  await rolledBack(async (db) => {
    const s = await setup(db)
    const cedar = await s.company('Cedar')
    const closed = await s.request(cedar, 'Closed')
    const sent = await s.request(cedar, 'Sent')

    const lowWorking = await s.trainee('Low And Working')
    await s.placement(await s.match(closed, lowWorking, 'Accepted'), 'Kept')
    const lowWaiting = await s.trainee('Low And Waiting')
    await s.match(sent, lowWaiting, 'Sent')
    const fine = await s.trainee('Fine And Never Sent')
    await s.day('2026-11-02', [
      [lowWorking, 'Absent'],
      [lowWaiting, 'Absent'],
      [fine, 'Present'],
    ])

    const ids = async (query: ListTraineesQuery) =>
      (await s.list(query)).map((row) => row.userId).sort((a, b) => a - b)
    const sorted = (...values: number[]) => values.sort((a, b) => a - b)

    assert.deepEqual(await ids({}), sorted(lowWorking, lowWaiting, fine))
    assert.deepEqual(await ids({ underMinimum: true }), sorted(lowWorking, lowWaiting))
    assert.deepEqual(await ids({ underMinimum: false }), [fine])
    assert.deepEqual(await ids({ working: true }), [lowWorking])
    assert.deepEqual(await ids({ working: false }), sorted(lowWaiting, fine))
    assert.deepEqual(await ids({ matchingStatus: 'Waiting' }), [lowWaiting])
    assert.deepEqual(await ids({ matchingStatus: 'NeverSent' }), [fine])
    assert.deepEqual(await ids({ underMinimum: true, working: false }), [lowWaiting])
    assert.deepEqual(await ids({ matchingStatus: 'Waiting', working: true }), [])
  })
})

function get(path: string, userId?: number) {
  return fetch(`${baseUrl}/api/trainees${path}`, {
    headers: userId ? { 'X-Dev-User-Id': String(userId) } : {},
  })
}

async function bodyOf(path: string, userId: number) {
  const response = await get(path, userId)
  assert.equal(response.status, 200, path)
  return (await response.json()) as { data: Record<string, unknown>[]; minRate: number }
}

async function rowsOf(path: string, userId: number) {
  return (await bodyOf(path, userId)).data
}

test('The list: nobody signed in 401, the officer and a trainee 403, the trainer their cohorts', async () => {
  assert.equal((await get('')).status, 401)
  assert.equal((await get('', MONA)).status, 403)
  assert.equal((await get('', JENEEN)).status, 403)

  const all = await rowsOf('', JOSEPH)
  assert.ok(all.length > 0)
  assert.deepEqual((await rowsOf('', RAZAN)).length, all.length)
  // One row per trainee
  assert.equal(new Set(all.map((row) => row.userId)).size, all.length)

  // Mohammad Dawi teaches cohorts 3 and 4, so those are the only ones he sees
  const dawi = await rowsOf('', DAWI)
  assert.ok(dawi.length > 0)
  assert.deepEqual([...new Set(dawi.map((row) => row.cohortNumber))].sort(), [3, 4])
})

test('As Joseph: Working and under 80% keep only those trainees', async () => {
  const working = await rowsOf('?working=true', JOSEPH)
  assert.ok(working.length > 0)
  for (const row of working) {
    assert.equal(row.matchingStatus, 'Working')
    assert.equal(typeof row.company, 'string')
  }

  // The list says which minimum its flags use: the one in Settings
  const { data: low, minRate } = await bodyOf('?underMinimum=true', JOSEPH)
  assert.equal(minRate, 80)
  assert.ok(low.some((row) => row.fullName === 'Bilal Odeh'))
  for (const row of low) {
    assert.equal(row.belowMinimum, true)
    assert.ok((row.attendanceRate as number) < minRate)
  }

  const waiting = await rowsOf('?matchingStatus=Waiting&cohortId=3', JOSEPH)
  for (const row of waiting) {
    assert.equal(row.matchingStatus, 'Waiting')
    assert.equal(row.cohortNumber, 3)
    assert.equal(row.company, null)
  }
})

test('Bad filter values give 400 on their field', async () => {
  for (const [query, field] of [
    ['?underMinimum=yes', 'underMinimum'],
    ['?working=1', 'working'],
    ['?matchingStatus=Hired', 'matchingStatus'],
    // An unknown filter is refused as a whole
    ['?status=Working', 'input'],
  ]) {
    const response = await get(query, JOSEPH)
    assert.equal(response.status, 400, query)
    const body = (await response.json()) as { details: { field: string }[] }
    assert.ok(
      body.details.some((detail) => detail.field === field),
      query,
    )
  }
})

test('The profile has the summary: both rates, the minimum flag, the status and the company', async () => {
  const response = await get('/24', JOSEPH)
  assert.equal(response.status, 200)
  const { data } = (await response.json()) as { data: Record<string, unknown> }
  assert.equal(data.fullName, 'Bilal Odeh')
  assert.equal(typeof data.absenceRate, 'number')
  assert.equal(data.belowMinimum, true)
  assert.equal(data.minRate, 80)
  assert.ok(typeof data.matchingStatus === 'string')
  assert.ok('company' in data)
  const history = data.enrollmentHistory as Record<string, unknown>[]
  assert.equal(typeof history[0].absenceRate, 'number')
})

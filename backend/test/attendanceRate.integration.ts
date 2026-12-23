// SCRUM-104 on real PostgreSQL: one attendance rate rule (db/attendanceRate.ts), the same number
// everywhere a rate shows. Every row is added inside a transaction that is rolled back, so
// nothing is saved and the other test files never see it.
import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import type { PoolClient } from 'pg'
import { absenceOf, rateOf, readMinRate } from '../src/db/attendanceRate'
import { pool } from '../src/db/database'
import { readMyAttendance, readRegister } from '../src/modules/attendance/attendanceRepository'
import { cohortRepository } from '../src/modules/cohorts/cohortRepository'
import { matchingRepository } from '../src/modules/matching/matchingRepository'
import { overviewRepository } from '../src/modules/overview/overviewRepository'
import { traineeRepository } from '../src/modules/trainees/traineeRepository'

after(() => pool.end())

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

// The rule on its own, over a list of days: each day is [has a recorded day, the mark or null]
async function formula(days: [boolean, string | null][]) {
  const values = days.length
    ? days.map(([day, status]) => `(${day ? 1 : 'NULL'}::int, ${status ? `'${status}'` : 'NULL'})`)
    : ['(NULL::int, NULL::text)']
  const where = days.length ? '' : 'WHERE false'
  const result = await pool.query<{ rate: number | null; absence: number | null }>(
    `SELECT ${rateOf('day', 'status')} AS rate, ${absenceOf('day', 'status')} AS absence
     FROM (VALUES ${values.join(', ')}) v(day, status) ${where}`,
  )
  return result.rows[0]
}

const many = (count: number, status: string | null): [boolean, string | null][] =>
  Array.from({ length: count }, () => [true, status])

test('The formula: excused days are left out, a missing mark is absent, the two add up to 100', async () => {
  // The ticket's example: 10 days, 1 excused, 9 present is 9 of 9
  assert.deepEqual(await formula([...many(9, 'Present'), [true, 'Excused']]), {
    rate: 100,
    absence: 0,
  })
  // Late counts as attended; Absent and a day with no mark do not
  assert.deepEqual(
    await formula([
      [true, 'Present'],
      [true, 'Late'],
      [true, 'Absent'],
      [true, null],
    ]),
    { rate: 50, absence: 50 },
  )
  // Only excused days, or no day at all: no rate
  assert.deepEqual(await formula(many(3, 'Excused')), { rate: null, absence: null })
  assert.deepEqual(await formula([]), { rate: null, absence: null })
  // The empty row a LEFT JOIN gives when there is no day is not an absent day
  assert.deepEqual(await formula([[false, null]]), { rate: null, absence: null })
  // One decimal, and still 100 in all after rounding (1 of 3, 1 of 16)
  assert.deepEqual(await formula([[true, 'Present'], ...many(2, 'Absent')]), {
    rate: 33.3,
    absence: 66.7,
  })
  const sixteenth = await formula([[true, 'Present'], ...many(15, 'Absent')])
  assert.equal(sixteenth.rate! + sixteenth.absence!, 100)
  // 6 of 7: the absence is 14.3, not the float 14.299999999999997
  assert.deepEqual(await formula([...many(6, 'Present'), [true, 'Absent']]), {
    rate: 85.7,
    absence: 14.3,
  })
})

test('Every absence rate has one decimal at most, for 1 to 40 days', async () => {
  // Every mix of attended and absent days, from 1 day to 40
  const result = await pool.query<{
    days: number
    attended: number
    rate: number
    absence: number
  }>(
    `SELECT n AS days, k AS attended, ${rateOf('i', 'status')} AS rate, ${absenceOf('i', 'status')} AS absence
     FROM generate_series(1, 40) n
     CROSS JOIN LATERAL generate_series(0, n) k
     CROSS JOIN LATERAL (
       SELECT i, CASE WHEN i <= k THEN 'Present' ELSE 'Absent' END AS status
       FROM generate_series(1, n) i
     ) d
     GROUP BY n, k`,
  )
  assert.equal(result.rows.length, 860)
  for (const row of result.rows) {
    const label = `${row.attended} of ${row.days}`
    assert.equal(row.absence, Number(row.absence.toFixed(1)), label)
    assert.equal(row.rate, Number(row.rate.toFixed(1)), label)
    assert.equal(Number((row.rate + row.absence).toFixed(1)), 100, label)
  }
})

test('The same trainee has the same rate on every page that shows one', async () => {
  await rolledBack(async (db) => {
    const id = async (text: string, values: unknown[]) =>
      (await db.query<{ id: number }>(text, values)).rows[0].id
    const user = (fullName: string, role = 'Trainee') =>
      id(
        `INSERT INTO Users (FullName, Email, PasswordHash, Role)
         VALUES ($1, $2, 'not a real hash', $3) RETURNING UserID AS id`,
        [fullName, `rates-${randomUUID()}@example.test`, role],
      )

    const director = await user('Rates Director', 'Director')
    const cohortId = await id(
      `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
       VALUES ($1, 1, '2026-11-02', '2099-12-31', 'InTraining') RETURNING CohortID AS id`,
      [randomInt(1_000_000, 2_000_000_000)],
    )
    const mixed = await user('Rates Mixed')
    const excusedOnly = await user('Rates Excused Only')
    const always = await user('Rates Always Here')
    for (const trainee of [mixed, excusedOnly, always]) {
      await db.query(
        `INSERT INTO Enrollments (TraineeID, CohortID, Status, JoinedAt)
         VALUES ($1, $2, 'InTraining', '2026-11-02')`,
        [trainee, cohortId],
      )
    }

    // Mixed: Present, Present, Late, Excused, Absent, and a day with no mark: 3 of 5 count
    const marks: Record<string, (string | null)[]> = {
      '2026-12-01': ['Present', 'Excused', 'Present'],
      '2026-12-02': ['Present', 'Excused', 'Present'],
      '2026-12-03': ['Late', 'Excused', 'Present'],
      '2026-12-04': ['Excused', 'Excused', 'Present'],
      '2026-12-07': ['Absent', 'Excused', 'Present'],
      '2026-12-08': [null, 'Excused', 'Late'],
    }
    for (const [date, statuses] of Object.entries(marks)) {
      const dayId = await id(
        `INSERT INTO AttendanceDays (CohortID, AttendanceDate, TakenBy)
         VALUES ($1, $2, $3) RETURNING AttendanceDayID AS id`,
        [cohortId, date, director],
      )
      const trainees = [mixed, excusedOnly, always]
      for (const [index, status] of statuses.entries()) {
        if (status === null) continue
        await db.query(
          `INSERT INTO AttendanceRecords (AttendanceDayID, TraineeID, Status, ArrivalTime)
           VALUES ($1, $2, $3, $4)`,
          [dayId, trainees[index], status, status === 'Late' ? '10:30' : null],
        )
      }
    }

    // A hiring request with both on its list, for the matching cards
    const companyName = `Rates ${randomUUID().slice(0, 8)}`
    await db.query(
      `INSERT INTO Companies (CompanyName, ContactName, CreatedBy) VALUES ($1, 'Someone', $2)`,
      [companyName, director],
    )
    const requestId = await id(
      `INSERT INTO HiringRequests (CompanyID, RoleTitle, DevelopersNeeded, JdText, Status, CreatedBy)
       VALUES ((SELECT CompanyID FROM Companies WHERE CompanyName = $1), 'Developer', 2,
               'A job description for the rate tests.', 'Matching', $2)
       RETURNING HiringRequestID AS id`,
      [companyName, director],
    )
    for (const trainee of [mixed, excusedOnly, always]) {
      await db.query(
        `INSERT INTO Matches (HiringRequestID, TraineeID, Source, AddedBy) VALUES ($1, $2, 'Lead', $3)`,
        [requestId, trainee, director],
      )
    }

    const expected = new Map([
      [mixed, 60],
      [excusedOnly, null],
      [always, 100],
    ])
    const check = (where: string, rates: Map<number, number | null>) => {
      for (const [trainee, rate] of expected) {
        assert.equal(rates.get(trainee), rate, `${where}, trainee ${trainee}`)
      }
    }

    const list = await traineeRepository.findTrainees({ cohortId }, null, db)
    check('the trainees list', new Map(list.map((row) => [row.userId, row.attendanceRate])))
    const mixedRow = list.find((row) => row.userId === mixed)!
    assert.equal(mixedRow.absenceRate, 40)
    assert.equal(mixedRow.belowMinimum, true)

    const profile = new Map<number, number | null>()
    for (const trainee of expected.keys()) {
      const [current] = await traineeRepository.findEnrollmentHistory(trainee, null, db)
      profile.set(trainee, current.attendanceRate)
    }
    check('the trainee profile', profile)

    const cohort = await cohortRepository.findCohortTrainees(cohortId, db)
    check('the cohort page', new Map(cohort.map((row) => [row.userId, row.attendanceRate])))

    const register = await readRegister(cohortId, '2026-12-01', db)
    check(
      'the register',
      new Map(
        (register.trainees as { traineeId: number; rate: number | null }[]).map((row) => [
          row.traineeId,
          row.rate,
        ]),
      ),
    )

    const mine = new Map<number, number | null>()
    for (const trainee of expected.keys()) {
      mine.set(trainee, (await readMyAttendance(trainee, '2026-12-01', db)).rate)
    }
    check('My attendance', mine)

    const matches = await matchingRepository.findMatches(requestId, db)
    check('the matching cards', new Map(matches.map((row) => [row.traineeId, row.attendanceRate])))

    // The overview lists only the one under the minimum, at the same rate. It shows the lowest
    // five, and other test files may add lower ones meanwhile, so it must be there only when the
    // list has room
    const low = await overviewRepository.findLowAttendance(db)
    const ours = low.items.filter((row) => expected.has(row.traineeId))
    assert.ok(ours.every((row) => row.traineeId === mixed && row.rate === 60))
    if (low.items.length < 5) assert.equal(ours.length, 1)

    // The cohort's average adds every counted day: (3 + 0 + 6) attended of (5 + 0 + 6)
    const summary = await cohortRepository.findCohortById(cohortId, db)
    assert.equal(summary?.averageAttendance, 81.8)

    assert.equal(await readMinRate(db), 80)
  })
})

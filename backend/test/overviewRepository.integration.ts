// Overview queries on real PostgreSQL. Each test adds every row it needs, its own staff member and
// track included, inside one transaction that is rolled back, so nothing is saved and the other
// test files never see them. The snapshot is taken by the first query, so "before" and "after"
// differ only by what the test added.
import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import type { PoolClient } from 'pg'
import { pool } from '../src/db/database'
import {
  OVERVIEW_LIST_LIMIT,
  overviewRepository as overview,
} from '../src/modules/overview/overviewRepository'

after(() => pool.end())

const today = "(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Beirut')::date"
const monday = `date_trunc('week', ${today})::date`

type Mark = [traineeId: number, status: string]

// The rows every test builds on, made inside its transaction
async function setup(db: PoolClient) {
  const sql = async <T>(text: string, values: unknown[] = []) =>
    (await db.query(text, values)).rows[0] as T

  const user = async (fullName: string, role = 'Trainee') =>
    (
      await sql<{ id: number }>(
        `INSERT INTO Users (FullName, Email, PasswordHash, Role)
         VALUES ($1, $2, 'not a real hash', $3) RETURNING UserID AS id`,
        [fullName, `overview-${randomUUID()}@example.test`, role],
      )
    ).id

  const staff = await user('Overview Staff', 'Director')
  const trackName = `Overview ${randomUUID().slice(0, 8)}`
  const track = (
    await sql<{ id: number }>(
      'INSERT INTO Tracks (TrackName, IsCohortTrack) VALUES ($1, TRUE) RETURNING TrackID AS id',
      [trackName],
    )
  ).id

  return {
    staff,
    trackName,
    user,

    async cohort(status: string, dates = ['2026-01-01', '2099-12-31']) {
      const number = randomInt(1_000_000, 2_000_000_000)
      const row = await sql<{ id: number }>(
        `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
         VALUES ($1, $2, $3, $4, $5) RETURNING CohortID AS id`,
        [number, track, dates[0], dates[1], status],
      )
      return { id: row.id, number }
    },

    // A trainee in the cohort between two dates (SQL expressions); left is null while they stay
    async enrolled(cohortId: number, status: string, joined: string, left = 'NULL', name = '') {
      const id = await user(name || `Overview Trainee ${randomUUID().slice(0, 8)}`)
      await db.query(
        `INSERT INTO Enrollments (TraineeID, CohortID, Status, JoinedAt, LeftAt)
         VALUES ($1, $2, $3, ${joined}, ${left})`,
        [id, cohortId, status],
      )
      return id
    },

    // Trainees named Overview Trainee 1, 2 and so on: the ones in training joined two weeks ago,
    // the graduated and dropped ones left before this week
    async trainees(cohortId: number, statuses: string[]) {
      const ids: number[] = []
      for (const [index, status] of statuses.entries()) {
        const gone = status === 'Graduated' || status === 'Dropped'
        ids.push(
          await this.enrolled(
            cohortId,
            status,
            gone ? `${today} - 30` : `${today} - 14`,
            gone ? `${today} - 20` : 'NULL',
            `Overview Trainee ${index + 1}`,
          ),
        )
      }
      return ids
    },

    // One attendance day on the date (an SQL expression) with a mark for each trainee given
    async day(cohortId: number, date: string, marks: Mark[]) {
      const row = await sql<{ id: number }>(
        `INSERT INTO AttendanceDays (CohortID, AttendanceDate, TakenBy)
         VALUES ($1, ${date}, $2) RETURNING AttendanceDayID AS id`,
        [cohortId, staff],
      )
      for (const [traineeId, status] of marks) {
        await db.query(
          `INSERT INTO AttendanceRecords (AttendanceDayID, TraineeID, Status, ArrivalTime)
           VALUES ($1, $2, $3::attendance_status,
                   CASE WHEN $3::attendance_status = 'Late' THEN TIME '09:20' END)`,
          [row.id, traineeId, status],
        )
      }
    },

    async company() {
      return sql<{ id: number; name: string }>(
        `INSERT INTO Companies (CompanyName, ContactName, CreatedBy)
         VALUES ($1, 'Test contact', $2) RETURNING CompanyID AS id, CompanyName AS name`,
        [`Overview Company ${randomUUID()}`, staff],
      )
    },
  }
}

async function rolledBack(work: (db: PoolClient) => Promise<void>) {
  const db = await pool.connect()
  try {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ')
    await work(db)
  } finally {
    await db.query('ROLLBACK')
    db.release()
  }
}

// Inside the transaction only, so the cohorts the test adds are the only ones in training
async function onlyTestCohortsInTraining(db: PoolClient) {
  await db.query("UPDATE Cohorts SET Status = 'Closed' WHERE Status = 'InTraining'")
}

async function setMinimum(db: PoolClient, rate: string) {
  await db.query("UPDATE Settings SET SettingValue = $1 WHERE SettingKey = 'min_attendance_rate'", [
    rate,
  ])
}

const dateOf = async (db: PoolClient, expression: string) =>
  (await db.query<{ d: string }>(`SELECT (${expression})::text AS d`)).rows[0].d

test('Today is null until a cohort in training takes attendance, then counts every mark', async () => {
  await rolledBack(async (db) => {
    await onlyTestCohortsInTraining(db)
    const fx = await setup(db)
    const taken = await fx.cohort('InTraining')
    const notTaken = await fx.cohort('InTraining')
    const [a, b, c, d] = await fx.trainees(taken.id, Array(4).fill('InTraining'))
    const [late] = await fx.trainees(notTaken.id, ['InTraining'])
    // Yesterday's sheet doesn't make today taken
    await fx.day(notTaken.id, `${today} - 1`, [[late, 'Present']])
    assert.equal(await overview.findToday(db), null)

    await fx.day(taken.id, today, [
      [a, 'Present'],
      [b, 'Late'],
      [c, 'Absent'],
      [d, 'Excused'],
    ])
    // A closed cohort's sheet for today is not counted
    const closed = await fx.cohort('Closed')
    const [e] = await fx.trainees(closed.id, ['InTraining'])
    await fx.day(closed.id, today, [[e, 'Absent']])

    assert.deepEqual(await overview.findToday(db), {
      date: await dateOf(db, today),
      presentOrLate: 2,
      absent: 1,
      excused: 1,
      total: 4,
      notTakenCohorts: [notTaken.number],
    })
  })
})

test('Today counts everyone enrolled that day: a missing mark is absent, joined later or left before is not counted', async () => {
  await rolledBack(async (db) => {
    await onlyTestCohortsInTraining(db)
    const fx = await setup(db)
    const cohort = await fx.cohort('InTraining')
    // Ahmad and Sara come; Mohammad is enrolled but has no mark
    const [ahmad, sara] = await fx.trainees(cohort.id, Array(3).fill('InTraining'))
    await fx.enrolled(cohort.id, 'Enrolled', `${today} + 1`)
    const leftYesterday = await fx.enrolled(cohort.id, 'Dropped', `${today} - 30`, `${today} - 1`)
    // The trainee who left still has an old mark for today, which is not counted
    await fx.day(cohort.id, today, [
      [ahmad, 'Present'],
      [sara, 'Present'],
      [leftYesterday, 'Present'],
    ])

    assert.deepEqual(await overview.findToday(db), {
      date: await dateOf(db, today),
      presentOrLate: 2,
      absent: 1,
      excused: 0,
      total: 3,
      notTakenCohorts: [],
    })
  })
})

test('The week counts everyone enrolled on each day, a missing mark as absent, and the trainees now', async () => {
  await rolledBack(async (db) => {
    const fx = await setup(db)
    const cohort = await fx.cohort('InTraining')
    const [a, b, c] = await fx.trainees(cohort.id, ['InTraining', 'Enrolled', 'InTraining'])
    const joinedTuesday = await fx.enrolled(cohort.id, 'InTraining', `${monday} + 1`)
    const leftMonday = await fx.enrolled(cohort.id, 'Dropped', `${today} - 30`, monday)
    // Monday: a, b, c and the trainee who left that day were enrolled; c has no mark
    await fx.day(cohort.id, monday, [
      [a, 'Present'],
      [b, 'Absent'],
      [leftMonday, 'Late'],
    ])
    // Wednesday: a, b, c and the trainee who joined on Tuesday; the one who left has an old mark
    await fx.day(cohort.id, `${monday} + 2`, [
      [a, 'Excused'],
      [b, 'Present'],
      [c, 'Absent'],
      [joinedTuesday, 'Present'],
      [leftMonday, 'Present'],
    ])
    // A day outside this week is not shown
    await fx.day(cohort.id, `${monday} - 3`, [[a, 'Present']])

    const found = (await overview.findTrainingCohorts(db)).find((row) => row.cohortId === cohort.id)
    // One query for the five dates: a client runs one query at a time
    const dates = (
      await db.query<{ d: string }>(
        `SELECT (${monday} + n)::text AS d FROM generate_series(0, 4) AS n ORDER BY n`,
      )
    ).rows.map((row) => row.d)
    assert.deepEqual(found, {
      cohortId: cohort.id,
      cohortNumber: cohort.number,
      trackName: fx.trackName,
      // In the cohort now: a, b, c and the one who joined on Tuesday
      traineeCount: 4,
      week: [
        { date: dates[0], presentOrLate: 2, total: 4 },
        { date: dates[1], presentOrLate: null, total: null },
        { date: dates[2], presentOrLate: 2, total: 4 },
        { date: dates[3], presentOrLate: null, total: null },
        { date: dates[4], presentOrLate: null, total: null },
      ],
    })
    const closed = await fx.cohort('Closed')
    const ids = (await overview.findTrainingCohorts(db)).map((row) => row.cohortId)
    assert.ok(!ids.includes(closed.id))
  })
})

test('The cohorts table: in training, upcoming, then only the last one that closed', async () => {
  await rolledBack(async (db) => {
    const fx = await setup(db)
    const upcoming = await fx.cohort('Upcoming', ['2099-01-01', '2099-06-01'])
    const lastClosed = await fx.cohort('Closed', ['2099-01-01', '2099-12-31'])
    const olderClosed = await fx.cohort('Closed', ['2025-01-01', '2025-06-01'])
    await fx.trainees(lastClosed.id, ['Graduated', 'Graduated', 'Dropped'])

    const rows = await overview.findCohorts(db)
    const ids = rows.map((row) => row.cohortId)
    assert.ok(ids.includes(upcoming.id))
    assert.ok(!ids.includes(olderClosed.id))
    assert.deepEqual(
      rows.filter((row) => row.status === 'Closed'),
      [
        {
          cohortId: lastClosed.id,
          cohortNumber: lastClosed.number,
          trackName: fx.trackName,
          status: 'Closed',
          startDate: '2099-01-01',
          endDate: '2099-12-31',
          traineeCount: 2,
        },
      ],
    )
    const rank = (status: string) => ['InTraining', 'Upcoming', 'Closed'].indexOf(status)
    const order = rows.map((row) => rank(row.status))
    assert.deepEqual(
      order,
      [...order].sort((x, y) => x - y),
    )
    assert.equal(rows.find((row) => row.cohortId === upcoming.id)?.traineeCount, 0)
  })
})

test('Low attendance lists the lowest five, counts them all, and follows the minimum', async () => {
  await rolledBack(async (db) => {
    await onlyTestCohortsInTraining(db)
    await setMinimum(db, '80')
    const fx = await setup(db)
    const cohort = await fx.cohort('InTraining')
    const absent = await fx.trainees(cohort.id, Array(6).fill('InTraining'))
    const [twoOfThree, always] = await fx.trainees(cohort.id, ['InTraining', 'InTraining'])
    const all = (status: string): Mark[] => absent.map((id) => [id, status])
    await fx.day(cohort.id, `${today} - 3`, [
      ...all('Absent'),
      [twoOfThree, 'Present'],
      [always, 'Present'],
    ])
    await fx.day(cohort.id, `${today} - 2`, [
      ...all('Excused'),
      [twoOfThree, 'Late'],
      [always, 'Present'],
    ])
    await fx.day(cohort.id, `${today} - 1`, [
      ...all('Absent'),
      [twoOfThree, 'Absent'],
      [always, 'Late'],
    ])

    const low = await overview.findLowAttendance(db)
    assert.equal(low.minRate, 80)
    assert.equal(low.total, 7)
    assert.equal(low.items.length, OVERVIEW_LIST_LIMIT)
    assert.deepEqual(
      low.items,
      absent.slice(0, OVERVIEW_LIST_LIMIT).map((traineeId, index) => ({
        traineeId,
        fullName: `Overview Trainee ${index + 1}`,
        cohortId: cohort.id,
        cohortNumber: cohort.number,
        rate: 0,
      })),
    )

    await setMinimum(db, '60')
    assert.equal((await overview.findLowAttendance(db)).total, 6)
  })
})

test('A rate keeps one decimal, a missing mark counts as absent, and a newcomer is not low', async () => {
  await rolledBack(async (db) => {
    await onlyTestCohortsInTraining(db)
    // With no setting the minimum is 80
    await db.query("DELETE FROM Settings WHERE SettingKey = 'min_attendance_rate'")
    const fx = await setup(db)
    const cohort = await fx.cohort('InTraining')
    const [twoOfThree, always] = await fx.trainees(cohort.id, ['InTraining', 'InTraining'])
    await fx.enrolled(cohort.id, 'InTraining', today)
    await fx.day(cohort.id, `${today} - 3`, [
      [twoOfThree, 'Present'],
      [always, 'Present'],
    ])
    await fx.day(cohort.id, `${today} - 2`, [
      [twoOfThree, 'Late'],
      [always, 'Late'],
    ])
    await fx.day(cohort.id, `${today} - 1`, [[always, 'Present']])

    assert.deepEqual(await overview.findLowAttendance(db), {
      minRate: 80,
      total: 1,
      items: [
        {
          traineeId: twoOfThree,
          fullName: 'Overview Trainee 1',
          cohortId: cohort.id,
          cohortNumber: cohort.number,
          rate: 66.7,
        },
      ],
    })
  })
})

test('Pending absence requests: the soonest five with names, and how many wait in all', async () => {
  await rolledBack(async (db) => {
    const before = await overview.findPendingAbsenceRequests(db)
    const fx = await setup(db)
    const trainee = await fx.user('Overview Absent Trainee')
    const ids: number[] = []
    for (const day of [6, 2, 4, 1, 5, 3]) {
      const result = await db.query<{ id: number }>(
        `INSERT INTO AbsenceRequests (TraineeID, StartDate, EndDate, Reason)
         VALUES ($1, $2::date, $2::date + 1, 'Test') RETURNING AbsenceRequestID AS id`,
        [trainee, `2000-01-0${day}`],
      )
      ids[day] = result.rows[0].id
    }
    await db.query(
      `INSERT INTO AbsenceRequests (TraineeID, StartDate, EndDate, Reason, Status, ReviewedBy, ReviewedAt)
       VALUES ($1, '1999-01-01', '1999-01-01', 'Answered', 'Approved', $2, CURRENT_TIMESTAMP)`,
      [trainee, fx.staff],
    )

    const pending = await overview.findPendingAbsenceRequests(db)
    assert.equal(pending.total, before.total + 6)
    assert.deepEqual(
      pending.items,
      [1, 2, 3, 4, 5].map((day) => ({
        absenceRequestId: ids[day],
        traineeId: trainee,
        fullName: 'Overview Absent Trainee',
        startDate: `2000-01-0${day}`,
        endDate: `2000-01-0${day + 1}`,
      })),
    )
  })
})

test('Hiring requests: open ones count Sent too, waiting ones are Open or Matching, soonest first', async () => {
  await rolledBack(async (db) => {
    const before = await overview.findHiringRequests(db)
    const fx = await setup(db)
    const company = await fx.company()
    const ids: Record<string, number> = {}
    for (const [status, deadline] of [
      ['Open', '2000-01-02'],
      ['Matching', '2000-01-01'],
      ['Sent', '2000-01-01'],
      ['Closed', '2000-01-01'],
      ['Cancelled', '2000-01-01'],
    ]) {
      const result = await db.query<{ id: number }>(
        `INSERT INTO HiringRequests
           (CompanyID, RoleTitle, DevelopersNeeded, Deadline, JdFilePath, Status, CreatedBy)
         VALUES ($1, $2, 3, $3, 'uploads/jds/test.pdf', $4, $5) RETURNING HiringRequestID AS id`,
        [company.id, `${status} role`, deadline, status, fx.staff],
      )
      ids[status] = result.rows[0].id
    }

    const now = await overview.findHiringRequests(db)
    assert.equal(now.open, before.open + 3)
    assert.equal(now.waitingForMatching.total, before.waitingForMatching.total + 2)
    const waiting = (status: 'Open' | 'Matching') => ({
      hiringRequestId: ids[status],
      companyName: company.name,
      roleTitle: `${status} role`,
      developersNeeded: 3,
      status,
    })
    assert.deepEqual(now.waitingForMatching.items.slice(0, 2), [
      waiting('Matching'),
      waiting('Open'),
    ])
    assert.ok(now.waitingForMatching.items.length <= OVERVIEW_LIST_LIMIT)
  })
})

// A company, a closed request and a way to place a new trainee there on a date (an SQL expression)
async function placements(db: PoolClient) {
  const fx = await setup(db)
  const company = await fx.company()
  const request = await db.query<{ id: number }>(
    `INSERT INTO HiringRequests (CompanyID, RoleTitle, DevelopersNeeded, JdFilePath, Status, CreatedBy)
     VALUES ($1, 'Test role', 9, 'uploads/jds/test.pdf', 'Closed', $2) RETURNING HiringRequestID AS id`,
    [company.id, fx.staff],
  )
  return {
    companyName: company.name,
    async place(fullName: string, startDate: string, outcome: string) {
      const traineeId = await fx.user(fullName)
      const result = await db.query<{ id: number; startDate: string }>(
        `WITH match AS (
           INSERT INTO Matches (HiringRequestID, TraineeID, Source, AddedBy, Status, SentAt, AnsweredAt)
           VALUES ($1, $2, 'Lead', $3, 'Accepted', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
           RETURNING MatchID
         )
         INSERT INTO Placements (MatchID, StartDate, Outcome)
         SELECT MatchID, ${startDate}, $4 FROM match
         RETURNING PlacementID AS id, StartDate::text AS "startDate"`,
        [request.rows[0].id, traineeId, fx.staff, outcome],
      )
      return { traineeId, placementId: result.rows[0].id, startDate: result.rows[0].startDate }
    },
  }
}

test('Placements: this year by outcome, and the five latest with trainee and company', async () => {
  await rolledBack(async (db) => {
    const before = await overview.findPlacements(db)
    const fx = await placements(db)
    const outcomes = ['Kept', 'InInternship', 'InInternship', 'NotKept', 'Left', 'Kept']
    const placed = []
    for (const [index, outcome] of outcomes.entries()) {
      placed.push({ ...(await fx.place(`Overview Placed ${index + 1}`, today, outcome)), outcome })
    }
    await fx.place('Overview Last Year', `(${today} - INTERVAL '1 year')::date`, 'InInternship')

    const now = await overview.findPlacements(db)
    assert.deepEqual(now.thisYear, {
      total: before.thisYear.total + 6,
      kept: before.thisYear.kept + 2,
      inInternship: before.thisYear.inInternship + 2,
      notKept: before.thisYear.notKept + 1,
      left: before.thisYear.left + 1,
    })
    // Started today, so newest; the same day goes by the newest placement first
    assert.deepEqual(
      now.recent,
      placed
        .slice(1)
        .reverse()
        .map((row, index) => ({
          placementId: row.placementId,
          traineeId: row.traineeId,
          fullName: `Overview Placed ${outcomes.length - index}`,
          companyName: fx.companyName,
          startDate: row.startDate,
          outcome: row.outcome,
        })),
    )
  })
})

test('A placement that starts after the day is not counted or listed yet', async () => {
  await rolledBack(async (db) => {
    const before = await overview.findPlacements(db)
    const fx = await placements(db)
    const future = await fx.place('Overview Future', `${today} + 3`, 'InInternship')

    const now = await overview.findPlacements(db)
    assert.deepEqual(now, before)

    // The day it starts, it counts and comes first
    const startDay = future.startDate
    const onStartDay = await overview.findPlacements(db, startDay)
    assert.equal(onStartDay.recent[0].placementId, future.placementId)
    const dayBefore = await overview.findPlacements(db, await dateOf(db, `'${startDay}'::date - 1`))
    assert.ok(!dayBefore.recent.some((row) => row.placementId === future.placementId))
    if (startDay.slice(0, 4) === (await dateOf(db, `'${startDay}'::date - 1`)).slice(0, 4)) {
      assert.equal(onStartDay.thisYear.total, dayBefore.thisYear.total + 1)
    }
  })
})

test('With no placement started yet, the counts are 0 and the list is empty', async () => {
  await rolledBack(async (db) => {
    assert.deepEqual(await overview.findPlacements(db, '1990-06-01'), {
      thisYear: { total: 0, kept: 0, inInternship: 0, notKept: 0, left: 0 },
      recent: [],
    })
  })
})

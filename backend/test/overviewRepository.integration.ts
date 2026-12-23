// Overview queries on real PostgreSQL. Each test adds its own rows inside one transaction that is
// rolled back, so nothing is saved and the other test files never see them. The snapshot is taken
// by the first query, so "before" and "after" differ only by what the test added.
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

async function cohort(db: PoolClient, status: string, dates = ['2026-01-01', '2099-12-31']) {
  const number = randomInt(1_000_000, 2_000_000_000)
  const result = await db.query<{ id: number }>(
    `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
     VALUES ($1, 1, $2, $3, $4) RETURNING CohortID AS id`,
    [number, dates[0], dates[1], status],
  )
  return { id: result.rows[0].id, number }
}

async function user(db: PoolClient, fullName: string) {
  const result = await db.query<{ id: number }>(
    `INSERT INTO Users (FullName, Email, PasswordHash, Role)
     VALUES ($1, $2, 'not a real hash', 'Trainee') RETURNING UserID AS id`,
    [fullName, `overview-${randomUUID()}@example.test`],
  )
  return result.rows[0].id
}

// New trainees named Overview Trainee 1, 2 and so on, enrolled two weeks ago with these statuses
async function trainees(db: PoolClient, cohortId: number, statuses: string[]) {
  const ids: number[] = []
  for (const [index, status] of statuses.entries()) {
    const id = await user(db, `Overview Trainee ${index + 1}`)
    await db.query(
      `INSERT INTO Enrollments (TraineeID, CohortID, Status, JoinedAt, LeftAt)
       VALUES ($1, $2, $3::enrollment_status, ${today} - 14,
               CASE WHEN $3::enrollment_status IN ('Graduated', 'Dropped') THEN ${today} END)`,
      [id, cohortId, status],
    )
    ids.push(id)
  }
  return ids
}

type Mark = [traineeId: number, status: string]

// One attendance day on the date (an SQL expression) with a mark for each trainee given
async function day(db: PoolClient, cohortId: number, date: string, marks: Mark[]) {
  const result = await db.query<{ id: number }>(
    `INSERT INTO AttendanceDays (CohortID, AttendanceDate, TakenBy)
     VALUES ($1, ${date}, 3) RETURNING AttendanceDayID AS id`,
    [cohortId],
  )
  for (const [traineeId, status] of marks) {
    await db.query(
      `INSERT INTO AttendanceRecords (AttendanceDayID, TraineeID, Status, ArrivalTime)
       VALUES ($1, $2, $3::attendance_status, CASE WHEN $3::attendance_status = 'Late' THEN TIME '09:20' END)`,
      [result.rows[0].id, traineeId, status],
    )
  }
}

test('Today is null until a cohort in training takes attendance, then counts every mark', async () => {
  await rolledBack(async (db) => {
    await onlyTestCohortsInTraining(db)
    const taken = await cohort(db, 'InTraining')
    const notTaken = await cohort(db, 'InTraining')
    const [a, b, c, d] = await trainees(db, taken.id, Array(4).fill('InTraining'))
    const [late] = await trainees(db, notTaken.id, ['InTraining'])
    // Yesterday's sheet doesn't make today taken
    await day(db, notTaken.id, `${today} - 1`, [[late, 'Present']])
    assert.equal(await overview.findToday(db), null)

    await day(db, taken.id, today, [
      [a, 'Present'],
      [b, 'Late'],
      [c, 'Absent'],
      [d, 'Excused'],
    ])
    // A closed cohort's sheet for today is not counted
    const closed = await cohort(db, 'Closed')
    const [e] = await trainees(db, closed.id, ['Graduated'])
    await day(db, closed.id, today, [[e, 'Absent']])

    const date = (await db.query(`SELECT ${today}::text AS date`)).rows[0].date
    assert.deepEqual(await overview.findToday(db), {
      date,
      presentOrLate: 2,
      absent: 1,
      excused: 1,
      total: 4,
      notTakenCohorts: [notTaken.number],
    })
  })
})

test('A cohort in training counts its trainees now and shows Monday to Friday of this week', async () => {
  await rolledBack(async (db) => {
    const fixture = await cohort(db, 'InTraining')
    const [a, b, c] = await trainees(db, fixture.id, [
      'InTraining',
      'Enrolled',
      'InTraining',
      'Dropped',
    ])
    await day(db, fixture.id, monday, [
      [a, 'Present'],
      [b, 'Absent'],
      [c, 'Late'],
    ])
    await day(db, fixture.id, `${monday} + 2`, [
      [a, 'Excused'],
      [b, 'Present'],
      [c, 'Absent'],
    ])
    // A day outside this week is not shown
    await day(db, fixture.id, `${monday} - 3`, [[a, 'Present']])

    const found = (await overview.findTrainingCohorts(db)).find(
      (row) => row.cohortId === fixture.id,
    )
    const dates = await db.query<{ d: string }>(
      `SELECT (${monday} + n)::text AS d FROM generate_series(0, 4) n ORDER BY n`,
    )
    assert.deepEqual(found, {
      cohortId: fixture.id,
      cohortNumber: fixture.number,
      trackName: 'Full stack',
      traineeCount: 3,
      week: [
        { date: dates.rows[0].d, presentOrLate: 2, total: 3 },
        { date: dates.rows[1].d, presentOrLate: null, total: null },
        { date: dates.rows[2].d, presentOrLate: 1, total: 3 },
        { date: dates.rows[3].d, presentOrLate: null, total: null },
        { date: dates.rows[4].d, presentOrLate: null, total: null },
      ],
    })
    const closed = await cohort(db, 'Closed')
    const ids = (await overview.findTrainingCohorts(db)).map((row) => row.cohortId)
    assert.ok(!ids.includes(closed.id))
  })
})

test('The cohorts table: in training, upcoming, then only the last one that closed', async () => {
  await rolledBack(async (db) => {
    const upcoming = await cohort(db, 'Upcoming', ['2099-01-01', '2099-06-01'])
    const lastClosed = await cohort(db, 'Closed', ['2099-01-01', '2099-12-31'])
    const olderClosed = await cohort(db, 'Closed', ['2025-01-01', '2025-06-01'])
    await trainees(db, lastClosed.id, ['Graduated', 'Graduated', 'Dropped'])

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
          trackName: 'Full stack',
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
    const fixture = await cohort(db, 'InTraining')
    const absent = await trainees(db, fixture.id, Array(6).fill('InTraining'))
    const [twoOfThree, always, dropped] = await trainees(db, fixture.id, [
      'InTraining',
      'InTraining',
      'Dropped',
    ])
    const all = (status: string): Mark[] => absent.map((id) => [id, status])
    await day(db, fixture.id, `${today} - 3`, [
      ...all('Absent'),
      [twoOfThree, 'Present'],
      [always, 'Present'],
      [dropped, 'Absent'],
    ])
    await day(db, fixture.id, `${today} - 2`, [
      ...all('Excused'),
      [twoOfThree, 'Late'],
      [always, 'Present'],
      [dropped, 'Absent'],
    ])
    await day(db, fixture.id, `${today} - 1`, [
      ...all('Absent'),
      [twoOfThree, 'Absent'],
      [always, 'Late'],
      [dropped, 'Absent'],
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
        cohortId: fixture.id,
        cohortNumber: fixture.number,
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
    const fixture = await cohort(db, 'InTraining')
    const [twoOfThree, always, newcomer] = await trainees(
      db,
      fixture.id,
      Array(3).fill('InTraining'),
    )
    await db.query(`UPDATE Enrollments SET JoinedAt = ${today} WHERE TraineeID = $1`, [newcomer])
    await day(db, fixture.id, `${today} - 3`, [
      [twoOfThree, 'Present'],
      [always, 'Present'],
    ])
    await day(db, fixture.id, `${today} - 2`, [
      [twoOfThree, 'Late'],
      [always, 'Late'],
    ])
    await day(db, fixture.id, `${today} - 1`, [[always, 'Present']])

    assert.deepEqual(await overview.findLowAttendance(db), {
      minRate: 80,
      total: 1,
      items: [
        {
          traineeId: twoOfThree,
          fullName: 'Overview Trainee 1',
          cohortId: fixture.id,
          cohortNumber: fixture.number,
          rate: 66.7,
        },
      ],
    })
  })
})

test('Pending absence requests: the soonest five with names, and how many wait in all', async () => {
  await rolledBack(async (db) => {
    const before = await overview.findPendingAbsenceRequests(db)
    const trainee = await user(db, 'Overview Absent Trainee')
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
       VALUES ($1, '1999-01-01', '1999-01-01', 'Answered', 'Approved', 2, CURRENT_TIMESTAMP)`,
      [trainee],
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
    const company = await db.query<{ id: number }>(
      `INSERT INTO Companies (CompanyName, ContactName, CreatedBy)
       VALUES ($1, 'Test contact', 9) RETURNING CompanyID AS id`,
      [`Overview Company ${randomUUID()}`],
    )
    const companyName = (
      await db.query('SELECT CompanyName AS n FROM Companies WHERE CompanyID = $1', [
        company.rows[0].id,
      ])
    ).rows[0].n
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
         VALUES ($1, $2, 3, $3, 'uploads/jds/test.pdf', $4, 9) RETURNING HiringRequestID AS id`,
        [company.rows[0].id, `${status} role`, deadline, status],
      )
      ids[status] = result.rows[0].id
    }

    const now = await overview.findHiringRequests(db)
    assert.equal(now.open, before.open + 3)
    assert.equal(now.waitingForMatching.total, before.waitingForMatching.total + 2)
    assert.deepEqual(now.waitingForMatching.items.slice(0, 2), [
      {
        hiringRequestId: ids.Matching,
        companyName,
        roleTitle: 'Matching role',
        developersNeeded: 3,
        status: 'Matching',
      },
      {
        hiringRequestId: ids.Open,
        companyName,
        roleTitle: 'Open role',
        developersNeeded: 3,
        status: 'Open',
      },
    ])
    assert.ok(now.waitingForMatching.items.length <= OVERVIEW_LIST_LIMIT)
  })
})

test('Placements: this year by outcome, and the latest ones with trainee and company', async () => {
  await rolledBack(async (db) => {
    const before = await overview.findPlacements(db)
    const company = await db.query<{ id: number; name: string }>(
      `INSERT INTO Companies (CompanyName, ContactName, CreatedBy)
       VALUES ($1, 'Test contact', 9) RETURNING CompanyID AS id, CompanyName AS name`,
      [`Overview Company ${randomUUID()}`],
    )
    const request = await db.query<{ id: number }>(
      `INSERT INTO HiringRequests (CompanyID, RoleTitle, DevelopersNeeded, JdFilePath, Status, CreatedBy)
       VALUES ($1, 'Test role', 2, 'uploads/jds/test.pdf', 'Closed', 9) RETURNING HiringRequestID AS id`,
      [company.rows[0].id],
    )
    const placed = async (fullName: string, startDate: string, outcome: string) => {
      const trainee = await user(db, fullName)
      const result = await db.query<{ id: number }>(
        `WITH match AS (
           INSERT INTO Matches (HiringRequestID, TraineeID, Source, AddedBy, Status, SentAt, AnsweredAt)
           VALUES ($1, $2, 'Lead', 3, 'Accepted', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
           RETURNING MatchID
         )
         INSERT INTO Placements (MatchID, StartDate, Outcome)
         SELECT MatchID, ${startDate}, $3 FROM match RETURNING PlacementID AS id`,
        [request.rows[0].id, trainee, outcome],
      )
      return { trainee, placementId: result.rows[0].id }
    }
    const latest = await placed('Overview Placed Trainee', `${today}`, 'Kept')
    await placed(
      'Overview Last Year Trainee',
      `(${today} - INTERVAL '1 year')::date`,
      'InInternship',
    )

    const now = await overview.findPlacements(db)
    assert.deepEqual(now.thisYear, {
      total: before.thisYear.total + 1,
      kept: before.thisYear.kept + 1,
      inInternship: before.thisYear.inInternship,
      notKept: before.thisYear.notKept,
      left: before.thisYear.left,
    })
    const date = (await db.query(`SELECT ${today}::text AS date`)).rows[0].date
    assert.deepEqual(now.recent[0], {
      placementId: latest.placementId,
      traineeId: latest.trainee,
      fullName: 'Overview Placed Trainee',
      companyName: company.rows[0].name,
      startDate: date,
      outcome: 'Kept',
    })
    assert.equal(now.recent.length, OVERVIEW_LIST_LIMIT)
  })
})

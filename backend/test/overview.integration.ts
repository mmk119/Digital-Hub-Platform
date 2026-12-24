// GET /api/overview on the real database: who gets in, what the director and the admin each get,
// and that every number matches the tables. Other test files add and remove rows at the same
// time, so the checks against the seed run again for a few seconds until a quiet moment.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import type { Overview } from '../src/modules/overview/overviewService'
import { listen } from './helpers'

const JOSEPH = 1 // director
const RAZAN = 2 // admin

let baseUrl: string
let close: () => Promise<void>

before(async () => {
  ;({ baseUrl, close } = await listen(app))
})

after(async () => {
  await close()
  await pool.end()
})

function get(userId?: number) {
  return fetch(`${baseUrl}/api/overview`, {
    headers: userId ? { 'X-Dev-User-Id': String(userId) } : {},
  })
}

async function overviewOf(userId: number): Promise<Overview> {
  const response = await get(userId)
  assert.equal(response.status, 200)
  return ((await response.json()) as { data: Overview }).data
}

// Runs the check until it passes, for at most about 5 seconds
async function eventually(check: () => Promise<void>) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await check()
    } catch (error) {
      if (attempt === 20) throw error
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
  }
}

const count = async (sql: string) => (await pool.query<{ n: number }>(sql)).rows[0].n

const today = "(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Beirut')::date"

test('Nobody signed in gets 401; a trainer, the employment officer and a trainee get 403', async () => {
  assert.equal((await get()).status, 401)
  for (const userId of [3, 9, 12]) {
    const response = await get(userId)
    assert.equal(response.status, 403, `user ${userId}`)
    assert.deepEqual(await response.json(), { error: "You don't have access to this." })
  }
})

test('The director and the admin get 200, never cached, with every part of the page', async () => {
  for (const userId of [JOSEPH, RAZAN]) {
    const response = await get(userId)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    const { data } = (await response.json()) as { data: Overview }
    assert.deepEqual(Object.keys(data).sort(), [
      'cohorts',
      'needsAttention',
      'openHiringRequests',
      'placedThisYear',
      'recentPlacements',
      'today',
      'traineesInTraining',
      'week',
    ])
    assert.deepEqual(Object.keys(data.needsAttention).sort(), [
      'absenceRequests',
      'lowAttendance',
      'minRate',
      'waitingForMatching',
    ])
  }
})

// Bilal's rate worked out here from his marks: the seed counts its dates from today, so the
// number moves from day to day (SCRUM-104 rule: excused left out, a missing mark is absent)
async function bilalRate(): Promise<number> {
  const { rows } = await pool.query<{ status: string | null }>(
    `SELECT r.Status AS status FROM AttendanceDays d
       JOIN Enrollments e ON e.TraineeID = 24 AND e.CohortID = d.CohortID
       LEFT JOIN AttendanceRecords r ON r.AttendanceDayID = d.AttendanceDayID AND r.TraineeID = 24
     WHERE d.CohortID = 4 AND d.AttendanceDate >= e.JoinedAt
       AND (e.LeftAt IS NULL OR d.AttendanceDate <= e.LeftAt)`,
  )
  const counted = rows.filter((row) => row.status !== 'Excused')
  const attended = counted.filter((row) => row.status === 'Present' || row.status === 'Late')
  return Math.round((1000 * attended.length) / counted.length) / 10
}

test('The seed: Joseph sees 18 trainees in Cohort 4 and Bilal Odeh under the minimum', async () => {
  await eventually(async () => {
    const data = await overviewOf(JOSEPH)
    const rate = await bilalRate()
    assert.ok(rate < 80)
    const cohort4 = data.week.find((cohort) => cohort.cohortNumber === 4)
    assert.equal(cohort4?.traineeCount, 18)
    assert.ok(data.traineesInTraining.cohorts.some((cohort) => cohort.cohortNumber === 4))
    assert.equal(data.needsAttention.minRate, 80)
    assert.deepEqual(
      data.needsAttention.lowAttendance.items.find((row) => row.fullName === 'Bilal Odeh'),
      { traineeId: 24, fullName: 'Bilal Odeh', cohortId: 4, cohortNumber: 4, rate },
    )
    assert.equal(cohort4?.days.length, 5)
    assert.equal(data.cohorts[0].status, 'InTraining')
  })
})

test('Razan gets the same page without the hiring and placement parts', async () => {
  await eventually(async () => {
    const joseph = await overviewOf(JOSEPH)
    const razan = await overviewOf(RAZAN)
    assert.equal(razan.openHiringRequests, null)
    assert.equal(razan.placedThisYear, null)
    assert.equal(razan.recentPlacements, null)
    assert.equal(razan.needsAttention.waitingForMatching, null)
    assert.notEqual(joseph.openHiringRequests, null)
    assert.notEqual(joseph.recentPlacements, null)
    // Everything else is the same for both
    assert.deepEqual(
      { ...razan, needsAttention: { ...razan.needsAttention, waitingForMatching: undefined } },
      {
        ...joseph,
        openHiringRequests: null,
        placedThisYear: null,
        recentPlacements: null,
        needsAttention: { ...joseph.needsAttention, waitingForMatching: undefined },
      },
    )
  })
})

test('Every count matches the tables', async () => {
  await eventually(async () => {
    const data = await overviewOf(JOSEPH)
    const expected = {
      traineesInTraining: await count(
        `SELECT COUNT(*)::int AS n FROM Enrollments e JOIN Cohorts c ON c.CohortID = e.CohortID
         WHERE c.Status = 'InTraining' AND e.Status IN ('Enrolled', 'InTraining')`,
      ),
      open: await count(
        "SELECT COUNT(*)::int AS n FROM HiringRequests WHERE Status IN ('Open', 'Matching', 'Sent')",
      ),
      waiting: await count(
        "SELECT COUNT(*)::int AS n FROM HiringRequests WHERE Status IN ('Open', 'Matching')",
      ),
      placed: await count(
        `SELECT COUNT(*)::int AS n FROM Placements
         WHERE StartDate >= date_trunc('year', ${today})::date AND StartDate <= ${today}`,
      ),
      pending: await count(
        "SELECT COUNT(*)::int AS n FROM AbsenceRequests WHERE Status = 'Pending'",
      ),
    }
    assert.deepEqual(
      {
        traineesInTraining: data.traineesInTraining.total,
        open: data.openHiringRequests?.total,
        waiting: data.openHiringRequests?.waitingForMatching,
        placed: data.placedThisYear?.total,
        pending: data.needsAttention.absenceRequests.total,
      },
      expected,
    )
    // The cards and the lists say the same
    assert.equal(data.needsAttention.waitingForMatching?.total, expected.waiting)
    assert.equal(
      data.traineesInTraining.total,
      data.week.reduce((sum, cohort) => sum + cohort.traineeCount, 0),
    )
  })
})

test('A day of the week matches the attendance taken that day', async () => {
  await eventually(async () => {
    const data = await overviewOf(JOSEPH)
    const cohort4 = data.week.find((cohort) => cohort.cohortNumber === 4)
    assert.ok(cohort4)
    for (const day of cohort4.days) {
      const taken = await pool.query<{ present: number; total: number }>(
        `SELECT COUNT(*) FILTER (WHERE r.Status IN ('Present', 'Late'))::int AS present,
                COUNT(*)::int AS total
         FROM AttendanceDays d
         JOIN Enrollments e ON e.CohortID = d.CohortID AND e.JoinedAt <= d.AttendanceDate
           AND (e.LeftAt IS NULL OR e.LeftAt >= d.AttendanceDate)
         LEFT JOIN AttendanceRecords r
           ON r.AttendanceDayID = d.AttendanceDayID AND r.TraineeID = e.TraineeID
         WHERE d.CohortID = 4 AND d.AttendanceDate = $1
         HAVING COUNT(d.AttendanceDayID) > 0`,
        [day.date],
      )
      const row = taken.rows[0]
      assert.deepEqual(
        { presentOrLate: day.presentOrLate, total: day.total },
        row
          ? { presentOrLate: row.present, total: row.total }
          : { presentOrLate: null, total: null },
        day.date,
      )
    }
  })
})

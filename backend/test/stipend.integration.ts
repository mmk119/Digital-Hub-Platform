import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import type { StipendResponse as Stipend } from '../src/modules/stipend/stipendRules'
import { listen } from './helpers'

test('Monthly stipend: attendance rules, month boundaries and role access', async (t) => {
  const server = await listen(app)
  const users: number[] = []
  const cohortIds: number[] = []

  t.after(async () => {
    try {
      await server.close()
      for (const id of cohortIds) {
        await pool.query('DELETE FROM AttendanceDays WHERE CohortID = $1', [id])
        await pool.query('DELETE FROM CohortStaff WHERE CohortID = $1', [id])
        await pool.query('DELETE FROM Enrollments WHERE CohortID = $1', [id])
        await pool.query('DELETE FROM Cohorts WHERE CohortID = $1', [id])
      }
      await pool.query('DELETE FROM Users WHERE UserID = ANY($1::int[])', [users])
    } finally {
      await pool.end()
    }
  })

  async function createUser(role: 'Trainee') {
    const result = await pool.query<{ id: number }>(
      `INSERT INTO Users (FullName, Email, PasswordHash, Role)
       VALUES ($1, $2, 'unused-test-hash', $3) RETURNING UserID AS id`,
      ['Stipend test ' + role, randomUUID() + '@example.test', role],
    )
    users.push(result.rows[0].id)
    return result.rows[0].id
  }

  const trainee = await createUser('Trainee')
  const other = await createUser('Trainee')
  // Reuse seed trainers so parallel staff tests still see only seed staff.
  const trainer = 8
  const outside = 5
  const cohort = await pool.query<{ id: number }>(
    `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
     VALUES ($1, 1, '2025-11-01', '2026-02-28', 'Closed') RETURNING CohortID AS id`,
    [randomInt(1000000, 2000000000)],
  )
  const cohortId = cohort.rows[0].id
  cohortIds.push(cohortId)
  await pool.query(
    `INSERT INTO CohortStaff (CohortID, TrackID, UserID, Position)
     VALUES ($1, 1, $2, 'Instructor')`,
    [cohortId, trainer],
  )
  await pool.query(
    `INSERT INTO Enrollments (TraineeID, CohortID, JoinedAt, LeftAt, Status)
     VALUES ($1, $2, '2025-12-31', '2026-01-07', 'Dropped')`,
    [trainee, cohortId],
  )
  await pool.query(
    `INSERT INTO AttendanceDays (CohortID, AttendanceDate, Mode, TakenBy)
     SELECT $1, d::date, CASE WHEN d::date = DATE '2026-01-01' THEN 'Remote'
       ELSE 'Onsite' END::attendance_mode, $2
     FROM unnest(ARRAY['2025-12-30','2025-12-31','2026-01-01','2026-01-02',
       '2026-01-03','2026-01-04','2026-01-05','2026-01-06','2026-01-08']) d`,
    [cohortId, trainer],
  )
  await pool.query(
    `INSERT INTO AttendanceRecords (AttendanceDayID, TraineeID, Status, ArrivalTime)
     SELECT AttendanceDayID, $2,
       CASE WHEN AttendanceDate IN ('2026-01-02', '2026-01-03') THEN 'Late'
            WHEN AttendanceDate = '2026-01-04' THEN 'Excused'
            WHEN AttendanceDate = '2026-01-05' THEN 'Absent'
            ELSE 'Present' END::attendance_status,
       CASE WHEN AttendanceDate = '2026-01-02' THEN TIME '10:30'
            WHEN AttendanceDate = '2026-01-03' THEN TIME '11:00' ELSE NULL END
     FROM AttendanceDays WHERE CohortID = $1 AND AttendanceDate <> '2026-01-06'`,
    [cohortId, trainee],
  )

  function get(path: string, userId?: number) {
    return fetch(server.baseUrl + '/api' + path, {
      headers: userId === undefined ? {} : { 'X-Dev-User-Id': String(userId) },
    })
  }

  async function read(path: string, userId: number): Promise<Stipend> {
    const response = await get(path, userId)
    const body = await response.json()
    assert.equal(response.status, 200, JSON.stringify(body))
    assert.match(response.headers.get('cache-control') ?? '', /no-store/)
    return body.data
  }

  const mine = '/me/stipend?month=2026-01'
  const staff = `/trainees/${trainee}/stipend?month=2026-01`

  await t.test(
    'Monthly total includes remote and late days, not holidays or outside enrollment',
    async () => {
      const january = await read(mine, trainee)
      assert.deepEqual(january, {
        month: '2026-01',
        total: 18.75,
        fullDays: 1,
        lateDays: 2,
        absentDays: 2,
        excusedDays: 1,
        partial: false,
        days: [
          { date: '2026-01-01', status: 'Present', arrivalTime: null, amount: 7.5 },
          { date: '2026-01-02', status: 'Late', arrivalTime: '10:30', amount: 5.89 },
          { date: '2026-01-03', status: 'Late', arrivalTime: '11:00', amount: 5.36 },
          { date: '2026-01-04', status: 'Excused', arrivalTime: null, amount: 0 },
          { date: '2026-01-05', status: 'Absent', arrivalTime: null, amount: 0 },
          { date: '2026-01-06', status: 'Absent', arrivalTime: null, amount: 0 },
        ],
      })
      const december = await read('/me/stipend?month=2025-12', trainee)
      assert.equal(december.total, 7.5)
      assert.deepEqual(
        december.days.map((day) => day.date),
        ['2025-12-31'],
      )
    },
  )

  await t.test('Only self, director, admin and assigned trainer can read', async () => {
    assert.equal((await get(mine)).status, 401)
    assert.equal((await get(staff)).status, 401)
    for (const id of [1, 2, 9, trainer]) assert.equal((await get(mine, id)).status, 403)
    for (const id of [9, trainee, other]) assert.equal((await get(staff, id)).status, 403)
    for (const id of [1, 2, trainer]) {
      assert.deepEqual(await read(staff, id), await read(mine, trainee))
    }
    assert.equal((await get(staff, outside)).status, 404)
    assert.equal((await get('/trainees/2147483647/stipend', 1)).status, 404)
    assert.equal((await get(mine + '&traineeId=' + other, trainee)).status, 400)
    assert.equal((await read(mine, other)).total, 0)
  })

  await t.test('Validates month and defaults to the Beirut month', async () => {
    for (const month of ['2026-13', '0000-01', '2026-1', '']) {
      assert.equal((await get('/me/stipend?month=' + month, trainee)).status, 400)
    }
    assert.equal((await get('/trainees/no/stipend', 1)).status, 400)
    const current = await pool.query<{ month: string }>(
      "SELECT to_char(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Beirut', 'YYYY-MM') AS month",
    )
    assert.equal((await read('/me/stipend', other)).month, current.rows[0].month)
    assert.deepEqual((await read('/me/stipend?month=2026-02', trainee)).days, [])
  })

  await t.test('Trainer stipend includes only their assigned cohorts', async () => {
    const first = await read(mine, trainee)

    const second = await pool.query<{ id: number }>(
      `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
       VALUES ($1, 1, '2026-01-08', '2026-02-28', 'Closed')
       RETURNING CohortID AS id`,
      [randomInt(1000000, 2000000000)],
    )
    const secondId = second.rows[0].id
    cohortIds.push(secondId)

    // The previously unrelated seed trainer teaches only the second fixture cohort.
    await pool.query(
      `INSERT INTO CohortStaff (CohortID, TrackID, UserID, Position)
       VALUES ($1, 1, $2, 'Instructor')`,
      [secondId, outside],
    )

    await pool.query(
      `INSERT INTO Enrollments (TraineeID, CohortID, JoinedAt, LeftAt, Status)
       VALUES ($1, $2, '2026-01-08', '2026-01-31', 'Dropped')`,
      [trainee, secondId],
    )

    await pool.query(
      `INSERT INTO AttendanceDays (CohortID, AttendanceDate, Mode, TakenBy)
       VALUES ($1, '2026-01-08', 'Onsite', $2),
              ($1, '2026-01-09', 'Remote', $2)`,
      [secondId, outside],
    )

    await pool.query(
      `INSERT INTO AttendanceRecords (AttendanceDayID, TraineeID, Status, ArrivalTime)
       SELECT AttendanceDayID, $2,
         CASE WHEN AttendanceDate = '2026-01-09' THEN 'Late'
              ELSE 'Present' END::attendance_status,
         CASE WHEN AttendanceDate = '2026-01-09' THEN TIME '11:00'
              ELSE NULL END
       FROM AttendanceDays WHERE CohortID = $1`,
      [secondId, trainee],
    )

    const secondOnly: Stipend = {
      month: '2026-01',
      total: 12.86,
      fullDays: 1,
      lateDays: 1,
      absentDays: 0,
      excusedDays: 0,
      // The outside trainer teaches only the second cohort, so the first one's days are left out
      partial: true,
      days: [
        { date: '2026-01-08', status: 'Present', arrivalTime: null, amount: 7.5 },
        { date: '2026-01-09', status: 'Late', arrivalTime: '11:00', amount: 5.36 },
      ],
    }

    const combined: Stipend = {
      ...first,
      total: 31.61,
      fullDays: 2,
      lateDays: 3,
      days: [...first.days, ...secondOnly.days],
    }

    // Each trainer sees only the days and earnings from their own cohort.
    assert.equal(first.total, 18.75)
    assert.deepEqual(await read(staff, trainer), { ...first, partial: true })
    assert.deepEqual(await read(staff, outside), secondOnly)

    // The trainee and unrestricted staff still see the entire month.
    assert.deepEqual(await read(mine, trainee), combined)
    assert.deepEqual(await read(staff, 1), combined)
    assert.deepEqual(await read(staff, 2), combined)

    // A trainer cannot see earnings from the other cohort's previous month.
    const december = await read('/trainees/' + trainee + '/stipend?month=2025-12', outside)
    assert.equal(december.total, 0)
    assert.deepEqual(december.days, [])

    // A trainer assigned to neither cohort still gets 404.
    assert.equal((await get(staff, 6)).status, 404)
  })
})

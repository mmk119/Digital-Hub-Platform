// SCRUM-84: verify personal attendance, enrollment dates and trainee privacy.
import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import test from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'

test('My attendance returns only the signed-in trainee attendance', async (t) => {
  const server = await listen(app)

  const users: number[] = []
  let cohortId: number | undefined

  // Remove only the isolated data created by this test.
  t.after(async () => {
    await server.close()

    try {
      if (cohortId) {
        await pool.query('DELETE FROM AttendanceDays WHERE CohortID = $1', [cohortId])

        await pool.query('DELETE FROM Enrollments WHERE CohortID = $1', [cohortId])

        await pool.query('DELETE FROM Cohorts WHERE CohortID = $1', [cohortId])
      }

      await pool.query('DELETE FROM Users WHERE UserID = ANY($1::int[])', [users])
    } finally {
      await pool.end()
    }
  })

  // Create an isolated cohort.
  const cohort = await pool.query(
    `INSERT INTO Cohorts (
       CohortNumber,
       TrackID,
       StartDate,
       EndDate,
       Status
     )
     VALUES ($1, 1, '2026-11-01', '2027-01-31', 'Closed')
     RETURNING CohortID AS id`,
    [randomInt(1000000, 2000000000)],
  )

  cohortId = cohort.rows[0].id

  // Create two trainees with separate accounts.
  for (const name of ['Test Trainee A', 'Test Trainee B']) {
    const user = await pool.query(
      `INSERT INTO Users (
         FullName,
         Email,
         PasswordHash,
         Role
       )
       VALUES ($1, $2, 'disabled', 'Trainee')
       RETURNING UserID AS id`,
      [name, randomUUID() + '@example.test'],
    )

    const traineeId: number = user.rows[0].id

    users.push(traineeId)

    // Dropped enrollments keep test trainees out of active lists.
    await pool.query(
      `INSERT INTO Enrollments (
         TraineeID,
         CohortID,
         JoinedAt,
         LeftAt,
         Status
       )
       VALUES ($1, $2, '2026-12-02', '2026-12-20', 'Dropped')`,
      [traineeId, cohortId],
    )
  }

  const [traineeA, traineeB] = users

  // Create attendance days before, during and after enrollment.
  await pool.query(
    `INSERT INTO AttendanceDays (
       CohortID,
       AttendanceDate,
       Mode,
       TakenBy
     )
     VALUES
       ($1, '2026-11-30', 'Onsite', 3),
       ($1, '2026-12-01', 'Onsite', 3),
       ($1, '2026-12-02', 'Onsite', 3),
       ($1, '2026-12-03', 'Remote', 3),
       ($1, '2026-12-04', 'Onsite', 3),
       ($1, '2026-12-20', 'Onsite', 3),
       ($1, '2026-12-21', 'Remote', 3),
       ($1, '2027-01-01', 'Onsite', 3)`,
    [cohortId],
  )

  // Trainee A has two Present marks, one Late and one Absent.
  await pool.query(
    `INSERT INTO AttendanceRecords (
       AttendanceDayID,
       TraineeID,
       Status,
       ArrivalTime
     )
     SELECT
       AttendanceDayID,
       $2,
       CASE
         WHEN AttendanceDate = '2026-12-03' THEN 'Late'
         WHEN AttendanceDate = '2026-12-04' THEN 'Absent'
         ELSE 'Present'
       END::attendance_status,
       CASE
         WHEN AttendanceDate = '2026-12-03' THEN TIME '09:15'
         ELSE NULL
       END
     FROM AttendanceDays
     WHERE CohortID = $1`,
    [cohortId, traineeA],
  )

  // Trainee B has different marks to verify data isolation.
  await pool.query(
    `INSERT INTO AttendanceRecords (
       AttendanceDayID,
       TraineeID,
       Status,
       ArrivalTime
     )
     SELECT
       AttendanceDayID,
       $2,
       'Absent',
       NULL
     FROM AttendanceDays
     WHERE CohortID = $1`,
    [cohortId, traineeB],
  )

  // Request monthly attendance as a signed-in user.
  const getAttendance = (userId: number, month = '2026-12') =>
    fetch(server.baseUrl + '/api/me/attendance?month=' + month, {
      headers: {
        'X-Dev-User-Id': String(userId),
      },
    })

  await t.test('Returns the signed-in trainee monthly attendance', async () => {
    const response = await getAttendance(traineeA)

    assert.equal(response.status, 200)

    const { data } = await response.json()

    assert.equal(data.days.length, 4)

    assert.deepEqual(data.days, [
      {
        date: '2026-12-02',
        mode: 'Onsite',
        status: 'Present',
        arrivalTime: null,
      },
      {
        date: '2026-12-03',
        mode: 'Remote',
        status: 'Late',
        arrivalTime: '09:15',
      },
      {
        date: '2026-12-04',
        mode: 'Onsite',
        status: 'Absent',
        arrivalTime: null,
      },
      {
        date: '2026-12-20',
        mode: 'Onsite',
        status: 'Present',
        arrivalTime: null,
      },
    ])
  })

  await t.test('Never returns another trainee attendance records', async () => {
    const responseA = await getAttendance(traineeA)
    const responseB = await getAttendance(traineeB)

    assert.equal(responseA.status, 200)
    assert.equal(responseB.status, 200)

    const { data: dataA } = await responseA.json()
    const { data: dataB } = await responseB.json()

    assert.equal(dataA.days.length, 4)
    assert.equal(dataB.days.length, 4)

    assert.equal(dataA.days[0].status, 'Present')
    assert.equal(dataB.days[0].status, 'Absent')

    assert.equal(dataA.days[1].status, 'Late')
    assert.equal(dataB.days[1].status, 'Absent')

    assert.equal(dataA.days[1].arrivalTime, '09:15')
    assert.equal(dataB.days[1].arrivalTime, null)

    assert.equal(dataA.rate, 75)
    assert.equal(dataB.rate, 0)

    assert.notDeepEqual(dataA.days, dataB.days)
  })

  await t.test('Rejects a trainee ID supplied in the query', async () => {
    const response = await fetch(
      server.baseUrl + '/api/me/attendance?month=2026-12&traineeId=' + traineeB,
      {
        headers: {
          'X-Dev-User-Id': String(traineeA),
        },
      },
    )

    assert.equal(response.status, 400)
  })

  await t.test('Excludes days before joining the cohort', async () => {
    const response = await getAttendance(traineeA)

    assert.equal(response.status, 200)

    const { data } = await response.json()

    assert.equal(data.days[0].date, '2026-12-02')

    assert.equal(
      data.days.some((day: { date: string }) => day.date === '2026-12-01'),
      false,
    )
  })

  await t.test('Excludes days after leaving the cohort', async () => {
    const response = await getAttendance(traineeA)

    assert.equal(response.status, 200)

    const { data } = await response.json()

    assert.equal(data.days[data.days.length - 1].date, '2026-12-20')

    assert.equal(
      data.days.some((day: { date: string }) => day.date === '2026-12-21'),
      false,
    )
  })

  await t.test('Includes both enrollment boundary dates', async () => {
    const response = await getAttendance(traineeA)

    assert.equal(response.status, 200)

    const { data } = await response.json()

    assert.equal(data.days[0].date, '2026-12-02')
    assert.equal(data.days[3].date, '2026-12-20')
  })

  await t.test('Counts Present and Late in the attendance rate', async () => {
    const response = await getAttendance(traineeA)

    assert.equal(response.status, 200)

    const { data } = await response.json()

    // Two Present days and one Late day out of four days.
    assert.equal(data.rate, 75)
  })

  await t.test('Returns the minimum attendance rate from Settings', async () => {
    const settings = await pool.query(
      `SELECT SettingValue
       FROM Settings
       WHERE SettingKey = 'min_attendance_rate'`,
    )

    const response = await getAttendance(traineeA)

    assert.equal(response.status, 200)

    const { data } = await response.json()

    const expectedRate = Number(settings.rows[0]?.settingvalue ?? 80)

    assert.equal(data.minRate, expectedRate)
  })

  await t.test('Returns arrival time only for Late records', async () => {
    const response = await getAttendance(traineeA)

    assert.equal(response.status, 200)

    const { data } = await response.json()

    assert.equal(data.days[0].arrivalTime, null)
    assert.equal(data.days[1].arrivalTime, '09:15')
    assert.equal(data.days[2].arrivalTime, null)
    assert.equal(data.days[3].arrivalTime, null)
  })

  await t.test('Returns an empty month with a null rate', async () => {
    const response = await getAttendance(traineeA, '2026-10')

    assert.equal(response.status, 200)

    const { data } = await response.json()

    assert.deepEqual(data.days, [])
    assert.equal(data.rate, null)
    assert.equal(typeof data.minRate, 'number')
  })

  await t.test('Rejects an invalid month', async () => {
    const response = await getAttendance(traineeA, '2026-13')

    assert.equal(response.status, 400)

    const body = await response.json()

    assert.equal(body.details[0].field, 'month')
    assert.equal(body.details[0].message, 'Use YYYY-MM.')
  })

  await t.test('Rejects a missing month', async () => {
    const response = await fetch(server.baseUrl + '/api/me/attendance', {
      headers: {
        'X-Dev-User-Id': String(traineeA),
      },
    })

    assert.equal(response.status, 400)

    const body = await response.json()

    assert.equal(body.details[0].field, 'month')
  })

  await t.test('Rejects an unauthenticated request', async () => {
    const response = await fetch(server.baseUrl + '/api/me/attendance?month=2026-12')

    assert.equal(response.status, 401)
  })

  await t.test('Prevents trainers from accessing trainee attendance', async () => {
    const response = await getAttendance(3)

    assert.equal(response.status, 403)
  })

  await t.test('Prevents directors from accessing trainee attendance', async () => {
    const response = await getAttendance(1)

    assert.equal(response.status, 403)
  })
})

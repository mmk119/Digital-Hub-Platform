// Attendance module: exercise real requests with an isolated cohort.
import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import test from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { withTransaction } from '../src/db/transaction'
import { replaceDay, insertRecords } from '../src/modules/attendance/attendanceRepository'
import { clearRecentHolidays, listen } from './helpers'

test('Attendance commits the whole class and rolls back failed writes', async (t) => {
  const server = await listen(app)
  await clearRecentHolidays(pool)
  const users: number[] = []
  let cohortId: number | undefined
  t.after(async () => {
    await server.close()
    try {
      if (cohortId) {
        await pool.query('DELETE FROM AttendanceDays WHERE CohortID = $1', [cohortId])
        await pool.query('DELETE FROM Enrollments WHERE CohortID = $1', [cohortId])
        await pool.query('DELETE FROM Cohorts WHERE CohortID = $1', [cohortId])
      }
      await pool.query('DELETE FROM AbsenceRequests WHERE TraineeID = ANY($1)', [users])
      await pool.query('DELETE FROM Users WHERE UserID = ANY($1)', [users])
    } finally {
      await pool.end()
    }
  })
  const result = await pool.query(
    `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
       VALUES ($1, 1, CURRENT_DATE-5, CURRENT_DATE+5, 'InTraining') RETURNING CohortID AS id,
       (now() AT TIME ZONE 'Asia/Beirut')::date::text AS today,
       ((now() AT TIME ZONE 'Asia/Beirut')::date+1)::text AS tomorrow,
       ((now() AT TIME ZONE 'Asia/Beirut')::date-1)::text AS yesterday`,
    [randomInt(1000000, 2000000000)],
  )
  cohortId = result.rows[0].id
  const { today: date, tomorrow, yesterday } = result.rows[0]
  await pool.query(
    "INSERT INTO CohortStaff (CohortID,TrackID,UserID,Position) VALUES ($1,1,3,'Lead')",
    [cohortId],
  )
  for (const name of ['Alex', 'Bea']) {
    const user = await pool.query(
      `INSERT INTO Users (FullName, Email, PasswordHash, Role)
       VALUES ($1, $2, 'disabled', 'Trainee') RETURNING UserID AS id`,
      [name, randomUUID() + '@example.test'],
    )
    const id = user.rows[0].id
    users.push(id)
    await pool.query(
      'INSERT INTO Enrollments (TraineeID, CohortID, JoinedAt) VALUES ($1, $2, CURRENT_DATE-3)',
      [id, cohortId],
    )
  }
  await pool.query(
    `INSERT INTO AbsenceRequests (TraineeID, StartDate, EndDate, Reason, Status, ReviewedBy, ReviewedAt)
       VALUES ($1, $2, $2, 'Test', 'Approved', 2, now())`,
    [users[1], date],
  )
  const path = '/cohorts/' + cohortId + '/attendance-days'
  const get = path + '/' + date
  const call = (url: string, method = 'GET', body?: unknown, user = 3) =>
    fetch(server.baseUrl + '/api' + url, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Dev-User-Id': String(user) },
      body: JSON.stringify(body),
    })
  const draft = await (await call(get)).json()
  assert.equal(draft.data.dayId, null)
  assert.equal(draft.data.records[1].status, 'Excused')
  const late = { traineeId: users[0], status: 'Late', arrivalTime: '09:10' }
  const excused = { traineeId: users[1], status: 'Excused', arrivalTime: null }
  const body = { date, mode: 'Onsite', records: [late, excused] }
  assert.equal((await call(get, 'GET', undefined, 4)).status, 404)
  assert.equal((await call(path, 'POST', body, 4)).status, 404)
  assert.equal((await call(path, 'POST', { ...body, date: tomorrow })).status, 400)
  for (const records of [
    [late],
    [late, late],
    [late, { ...excused, traineeId: 3 }],
    [{ ...late, arrivalTime: null }, excused],
    [{ ...late, status: 'Present' }, excused],
  ]) {
    assert.equal((await call(path, 'POST', { ...body, records })).status, 400)
  }
  assert.equal((await (await call(get)).json()).data.dayId, null)
  const saved = await call(path, 'POST', body)
  assert.equal(saved.status, 201)
  const { data } = await saved.json()
  const edit = '/attendance-days/' + data.dayId
  const duplicate = await call(path, 'POST', body)
  assert.equal(duplicate.status, 409)
  assert.equal((await duplicate.json()).error, 'Attendance for this day is already taken.')
  assert.equal((await call(edit, 'PUT', body, 4)).status, 404)
  assert.equal((await call(edit, 'PUT', { ...body, date: yesterday })).status, 400)
  // Bea's approved leave covers today only, so yesterday she can't be Excused (SCRUM-98)
  const past = await call(path, 'POST', {
    ...body,
    date: yesterday,
    records: [late, { ...excused, status: 'Absent' }],
  })
  assert.equal(past.status, 201)
  const pastId = (await past.json()).data.dayId
  assert.equal(
    (await call('/attendance-days/' + pastId, 'PUT', { ...body, date: yesterday })).status,
    400,
  )
  // Force a database check failure after deleting the old records.
  await assert.rejects(
    withTransaction(async (client) => {
      await replaceDay(client, data.dayId, 'Remote')
      await insertRecords(
        client,
        data.dayId,
        [{ traineeId: users[0], status: 'Late', arrivalTime: null }],
        3,
      )
    }),
    { code: '23514' },
  )
  assert.deepEqual((await (await call(get)).json()).data, data)
  const correction = {
    ...body,
    mode: 'Remote',
    records: [{ ...late, status: 'Present', arrivalTime: null }, excused],
  }
  assert.equal((await call(edit, 'PUT', correction)).status, 200)
  const updated = (await (await call(get)).json()).data
  assert.equal(updated.mode, 'Remote')
  assert.equal(updated.records.length, 2)
  assert.equal(updated.records[0].status, 'Present')
  assert.equal(updated.records[0].arrivalTime, null)
})

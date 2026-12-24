// SCRUM-99: the holiday list, who can change it, and no attendance on a holiday
// Every date here is years in the past or the future, so tests that take today's attendance never meet them
import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import test from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { lockDate } from '../src/modules/attendance/holidayRepository'
import { listen } from './helpers'

// A date as YYYY-MM-DD, days from today
async function dayFromToday(days: number) {
  const result = await pool.query<{ day: string }>(
    `SELECT ((now() AT TIME ZONE 'Asia/Beirut')::date + $1::int)::text AS "day"`,
    [days],
  )
  return result.rows[0].day
}

test('holidays: the list, who changes it, and no attendance on a holiday', async (t) => {
  const server = await listen(app)
  const dates: string[] = []
  const users: number[] = []
  let cohortId: number | undefined
  t.after(async () => {
    await server.close()
    try {
      await pool.query('DELETE FROM AuditLogs WHERE Entity = $1 AND Details->>$2 = ANY($3)', [
        'Holidays',
        'date',
        dates,
      ])
      await pool.query('DELETE FROM Holidays WHERE HolidayDate = ANY($1::date[])', [dates])
      if (cohortId) {
        await pool.query('DELETE FROM AttendanceDays WHERE CohortID = $1', [cohortId])
        await pool.query('DELETE FROM Enrollments WHERE CohortID = $1', [cohortId])
        await pool.query('DELETE FROM CohortStaff WHERE CohortID = $1', [cohortId])
        await pool.query('DELETE FROM Cohorts WHERE CohortID = $1', [cohortId])
      }
      await pool.query('DELETE FROM Users WHERE UserID = ANY($1)', [users])
    } finally {
      await pool.end()
    }
  })

  const call = (url: string, user: number | null, method = 'GET', body?: unknown) =>
    fetch(server.baseUrl + '/api' + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(user === null ? {} : { 'X-Dev-User-Id': String(user) }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  const json = async (response: Response) => ({
    status: response.status,
    ...(await response.json()),
  })

  // Far ahead, and a different day each run
  const future = await dayFromToday(randomInt(20000, 30000))
  dates.push(future)

  await t.test('everyone signed in reads the list, earliest first, with from and to', async () => {
    // Two holidays of our own, so the check doesn't hang on the seeded list
    const start = randomInt(10000, 15000)
    const pair = [await dayFromToday(start), await dayFromToday(start + 1)]
    dates.push(...pair)
    await pool.query(
      "INSERT INTO Holidays (HolidayDate, Name) VALUES ($1, 'Zeta Day'), ($2, 'Alpha Day')",
      pair,
    )

    const all = await json(await call('/holidays', 12))
    assert.equal(all.status, 200)
    const sorted = [...all.data].sort((a, b) => a.date.localeCompare(b.date))
    assert.deepEqual(all.data, sorted)

    const range = await json(await call(`/holidays?from=${pair[0]}&to=${pair[1]}`, 9))
    assert.deepEqual(range.data, [
      { date: pair[0], name: 'Zeta Day' },
      { date: pair[1], name: 'Alpha Day' },
    ])
    const onlyTo = await json(await call(`/holidays?from=${pair[1]}&to=${pair[1]}`, 9))
    assert.deepEqual(onlyTo.data, [{ date: pair[1], name: 'Alpha Day' }])

    const backwards = await json(await call(`/holidays?from=${pair[1]}&to=${pair[0]}`, 12))
    assert.equal(backwards.status, 400)
    assert.equal(backwards.details[0].field, 'to')
    assert.equal((await call('/holidays?from=2027-13-01', 12)).status, 400)
    assert.equal((await call('/holidays', null)).status, 401)
  })

  await t.test('only directors and admins add or remove a holiday', async () => {
    // Rim (trainer), Mona (officer) and Jeneen (trainee) can't
    for (const user of [3, 9, 12]) {
      assert.equal(
        (await call('/holidays', user, 'POST', { date: future, name: 'Test' })).status,
        403,
      )
      assert.equal((await call(`/holidays/2026-12-25`, user, 'DELETE')).status, 403)
    }
    assert.equal(
      (await call('/holidays', null, 'POST', { date: future, name: 'Test' })).status,
      401,
    )
  })

  await t.test(
    'the director adds one, the same day twice is a 409, the admin removes it',
    async () => {
      const added = await json(
        await call('/holidays', 1, 'POST', { date: future, name: '  Founders Day  ' }),
      )
      assert.equal(added.status, 201)
      assert.deepEqual(added.data, { date: future, name: 'Founders Day' })

      const twice = await json(await call('/holidays', 2, 'POST', { date: future, name: 'Again' }))
      assert.equal(twice.status, 409)
      assert.equal(twice.error, 'This day is already a holiday.')
      assert.deepEqual(twice.details, [
        { field: 'date', message: 'This day is already a holiday.' },
      ])

      const saved = await pool.query(
        'SELECT Name, CreatedBy FROM Holidays WHERE HolidayDate = $1',
        [future],
      )
      assert.deepEqual(saved.rows, [{ name: 'Founders Day', createdby: 1 }])

      const removed = await json(await call(`/holidays/${future}`, 2, 'DELETE'))
      assert.equal(removed.status, 200)
      assert.deepEqual(removed.data, { date: future, name: 'Founders Day' })
      const gone = await json(await call(`/holidays/${future}`, 2, 'DELETE'))
      assert.equal(gone.status, 404)
      assert.equal(gone.error, "This day isn't a holiday.")

      const audit = await pool.query(
        `SELECT UserID AS "userId", Action AS "action" FROM AuditLogs
         WHERE Entity = 'Holidays' AND Details->>'date' = $1 ORDER BY AuditLogID`,
        [future],
      )
      assert.deepEqual(audit.rows, [
        { userId: 1, action: 'holiday.add' },
        { userId: 2, action: 'holiday.remove' },
      ])
    },
  )

  await t.test('a holiday needs a date and a name of at most 100 characters', async () => {
    const cases = [
      [{ name: 'No date' }, 'date', 'Choose a date.'],
      [{ date: '2027-02-30', name: 'Bad date' }, 'date', 'Choose a date.'],
      [{ date: future, name: '   ' }, 'name', 'Write the name of the holiday.'],
      [{ date: future }, 'name', 'Write the name of the holiday.'],
      [
        { date: future, name: 'x'.repeat(101) },
        'name',
        'Keep the name to 100 characters or fewer.',
      ],
    ] as const
    for (const [body, field, message] of cases) {
      const result = await json(await call('/holidays', 1, 'POST', body))
      assert.equal(result.status, 400, JSON.stringify(body))
      assert.deepEqual(result.details, [{ field, message }])
    }
    const longest = await call('/holidays', 1, 'POST', { date: future, name: 'x'.repeat(100) })
    assert.equal(longest.status, 201)
    assert.equal((await call(`/holidays/${future}`, 1, 'DELETE')).status, 200)
  })

  // A cohort Rim takes, with one trainee, on days long past
  const holiday = await dayFromToday(-randomInt(3000, 6000))
  const taken = await dayFromToday(-randomInt(6001, 9000))
  dates.push(holiday, taken)
  const cohort = await pool.query<{ id: number }>(
    `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
       VALUES ($1, 1, $2::date - 10, CURRENT_DATE + 5, 'InTraining') RETURNING CohortID AS id`,
    [randomInt(1000000, 2000000000), taken],
  )
  cohortId = cohort.rows[0].id
  await pool.query(
    "INSERT INTO CohortStaff (CohortID, TrackID, UserID, Position) VALUES ($1, 1, 3, 'Lead')",
    [cohortId],
  )
  const trainee = await pool.query<{ id: number }>(
    `INSERT INTO Users (FullName, Email, PasswordHash, Role)
       VALUES ('Holiday Trainee', $1, 'disabled', 'Trainee') RETURNING UserID AS id`,
    [randomUUID() + '@example.test'],
  )
  users.push(trainee.rows[0].id)
  await pool.query(
    'INSERT INTO Enrollments (TraineeID, CohortID, JoinedAt) VALUES ($1, $2, $3::date - 5)',
    [trainee.rows[0].id, cohortId, taken],
  )
  const sheet = (date: string) => ({
    date,
    mode: 'Onsite',
    records: [{ traineeId: trainee.rows[0].id, status: 'Present' }],
  })
  const days = `/cohorts/${cohortId}/attendance-days`

  await t.test('a holiday shows on the day, and attendance on it is refused', async () => {
    await pool.query("INSERT INTO Holidays (HolidayDate, Name) VALUES ($1, 'Test Holiday')", [
      holiday,
    ])
    const day = await json(await call(`${days}/${holiday}`, 3))
    assert.equal(day.status, 200)
    assert.deepEqual(day.data.holiday, { date: holiday, name: 'Test Holiday' })

    const saved = await json(await call(days, 3, 'POST', sheet(holiday)))
    assert.equal(saved.status, 400)
    assert.equal(saved.error, "Test Holiday is a holiday, so attendance isn't taken.")
    const rows = await pool.query(
      'SELECT 1 FROM AttendanceDays WHERE CohortID = $1 AND AttendanceDate = $2',
      [cohortId, holiday],
    )
    assert.equal(rows.rowCount, 0)

    const normal = await json(await call(`${days}/${taken}`, 3))
    assert.equal(normal.data.holiday, null)
  })

  await t.test('a day with attendance taken cannot become a holiday', async () => {
    assert.equal((await call(days, 3, 'POST', sheet(taken))).status, 201)
    const result = await json(await call('/holidays', 2, 'POST', { date: taken, name: 'Late' }))
    assert.equal(result.status, 409)
    assert.deepEqual(result.details, [
      {
        field: 'date',
        message: "Attendance was already taken on this day, so it can't be a holiday.",
      },
    ])
  })

  await t.test('adding a holiday waits for an attendance save on the same date', async () => {
    const client = await pool.connect()
    let settled = false
    await client.query('BEGIN')
    await lockDate(client, future)
    const adding = call('/holidays', 1, 'POST', { date: future, name: 'Waits' }).then((r) => {
      settled = true
      return r
    })
    await new Promise((resolve) => setTimeout(resolve, 400))
    // Commit before checking, so a failed check never leaves the lock held
    await client.query('COMMIT')
    client.release()
    assert.equal(settled, false)
    assert.equal((await adding).status, 201)
  })
})

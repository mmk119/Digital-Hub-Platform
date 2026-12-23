// SCRUM-80: the home reads only the signed-in trainee and follows the board and register rules.
import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'
import type { TraineeHome } from '../src/modules/placements/placementRepository'

test('Trainee home: own attendance, absence requests and placement stage', async (t) => {
  const server = await listen(app)
  const users: number[] = []
  const requests: number[] = []
  let cohortId: number | undefined

  t.after(async () => {
    try {
      await server.close()
      await pool.query(
        'DELETE FROM Placements WHERE MatchID IN (SELECT MatchID FROM Matches WHERE HiringRequestID = ANY($1::int[]))',
        [requests],
      )
      await pool.query('DELETE FROM Matches WHERE HiringRequestID = ANY($1::int[])', [requests])
      await pool.query('DELETE FROM HiringRequests WHERE HiringRequestID = ANY($1::int[])', [
        requests,
      ])
      await pool.query('DELETE FROM AbsenceRequests WHERE TraineeID = ANY($1::int[])', [users])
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

  const todayResult = await pool.query<{ today: string }>(
    "SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Beirut')::date AS today",
  )
  const today = todayResult.rows[0].today
  const number = randomInt(1000000, 2000000000)
  const cohort = await pool.query<{ id: number }>(
    `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
     VALUES ($1, 1, $2::date - 10, $2::date + 3, 'Closed') RETURNING CohortID AS id`,
    [number, today],
  )
  cohortId = cohort.rows[0].id

  async function trainee(name: string, enrolled: boolean) {
    const result = await pool.query<{ id: number }>(
      `INSERT INTO Users (FullName, Email, PasswordHash, Role)
       VALUES ($1, $2, 'unused-test-hash', 'Trainee') RETURNING UserID AS id`,
      [name, randomUUID() + '@example.test'],
    )
    const id = result.rows[0].id
    users.push(id)
    if (enrolled) {
      // Keep isolated fixtures out of other tests' active trainee lists.
      await pool.query(
        `INSERT INTO Enrollments (TraineeID, CohortID, JoinedAt, LeftAt, Status)
         VALUES ($1, $2, $3::date - 4, $3::date, 'Dropped')`,
        [id, cohortId, today],
      )
    }
    return id
  }

  const a = await trainee('Home Test A', true)
  const b = await trainee('Home Test B', true)
  const newcomer = await trainee('Home Test Newcomer', false)

  await pool.query(
    `INSERT INTO AttendanceDays (CohortID, AttendanceDate, Mode, TakenBy)
     SELECT $1, $2::date + n, CASE WHEN n = 0 THEN 'Remote' ELSE 'Onsite' END::attendance_mode, 3
     FROM generate_series(-5, 1) n`,
    [cohortId, today],
  )
  // Five enrolled days: Present, Late, Excused, missing, Absent. Outside days are ignored.
  await pool.query(
    `INSERT INTO AttendanceRecords (AttendanceDayID, TraineeID, Status, ArrivalTime)
     SELECT AttendanceDayID, $2,
       CASE WHEN AttendanceDate = $3::date - 3 THEN 'Late'
            WHEN AttendanceDate = $3::date - 2 THEN 'Excused'
            WHEN AttendanceDate = $3::date THEN 'Absent'
            ELSE 'Present' END::attendance_status,
       CASE WHEN AttendanceDate = $3::date - 3 THEN TIME '09:15' ELSE NULL END
     FROM AttendanceDays WHERE CohortID = $1 AND AttendanceDate <> $3::date - 1`,
    [cohortId, a, today],
  )
  await pool.query(
    `INSERT INTO AttendanceRecords (AttendanceDayID, TraineeID, Status)
     SELECT AttendanceDayID, $2, 'Present' FROM AttendanceDays WHERE CohortID = $1`,
    [cohortId, b],
  )
  await pool.query(
    `INSERT INTO AbsenceRequests (TraineeID, StartDate, EndDate, Reason)
     VALUES ($1, $3::date, $3::date, 'Home test request'),
            ($2, $3::date, $3::date, 'Another trainee request'),
            ($2, $3::date + 1, $3::date + 1, 'Another future request')`,
    [a, b, today],
  )

  function get(userId?: number, query = '') {
    return fetch(server.baseUrl + '/api/me/home' + query, {
      headers: userId === undefined ? {} : { 'X-Dev-User-Id': String(userId) },
    })
  }

  async function home(userId: number, query = ''): Promise<TraineeHome> {
    const response = await get(userId, query)
    const body = await response.json()
    assert.equal(response.status, 200, JSON.stringify(body))
    return body.data
  }

  await t.test('Requires authentication and the Trainee role', async () => {
    assert.equal((await get()).status, 401)
    for (const staff of [1, 2, 3, 9]) assert.equal((await get(staff)).status, 403)
  })

  await t.test(
    'Uses enrollment dates, missing marks, Beirut today and the configured minimum',
    async () => {
      const data = await home(a)
      const minimum = await pool.query<{ rate: number }>(
        "SELECT COALESCE((SELECT SettingValue::float8 FROM Settings WHERE SettingKey = 'min_attendance_rate'), 80) AS rate",
      )
      assert.equal(data.fullName, 'Home Test A')
      assert.equal(data.cohortName, 'Cohort ' + number)
      assert.deepEqual(data.today, { status: 'Absent', mode: 'Remote' })
      assert.equal(data.rate, 40)
      assert.equal(data.minRate, minimum.rows[0].rate)
      assert.equal(data.pendingAbsenceRequests, 1)
      assert.deepEqual(data.placement, { stage: 'NotMatched', companyName: null })
    },
  )

  await t.test('Ignores another trainee id and never leaks their data', async () => {
    const own = await home(a)
    assert.deepEqual(await home(a, '?traineeId=' + b + '&userId=' + b), own)
    const other = await home(b)
    assert.equal(other.fullName, 'Home Test B')
    assert.equal(other.rate, 100)
    assert.equal(other.pendingAbsenceRequests, 2)
    assert.deepEqual(other.today, { status: 'Present', mode: 'Remote' })
  })

  await t.test('Returns a useful empty state for a trainee without an enrollment', async () => {
    const data = await home(newcomer)
    assert.equal(data.cohortName, null)
    assert.equal(data.rate, null)
    assert.equal(data.today, null)
    assert.equal(data.pendingAbsenceRequests, 0)
    assert.deepEqual(data.placement, { stage: 'NotMatched', companyName: null })
  })

  await t.test(
    'Suggested is not matched, Sent is waiting, active is working and finished stays history',
    async () => {
      const hiring = await pool.query<{ id: number }>(
        `INSERT INTO HiringRequests (CompanyID, RoleTitle, DevelopersNeeded, JdText, Status, CreatedBy)
       VALUES (3, $1, 1, 'Home test job description', 'Sent', 9) RETURNING HiringRequestID AS id`,
        ['Home test ' + randomUUID()],
      )
      const requestId = hiring.rows[0].id
      requests.push(requestId)
      const match = await pool.query<{ id: number }>(
        `INSERT INTO Matches (HiringRequestID, TraineeID, Source, AddedBy, Status)
       VALUES ($1, $2, 'Lead', 3, 'Suggested') RETURNING MatchID AS id`,
        [requestId, a],
      )
      const matchId = match.rows[0].id
      const company = await pool.query<{ name: string }>(
        'SELECT CompanyName AS name FROM Companies WHERE CompanyID = 3',
      )
      const companyName = company.rows[0].name
      assert.equal((await home(a)).placement.stage, 'NotMatched')
      await pool.query(
        "UPDATE Matches SET Status = 'Sent', SentAt = CURRENT_TIMESTAMP WHERE MatchID = $1",
        [matchId],
      )
      assert.deepEqual((await home(a)).placement, { stage: 'Matched', companyName })
      await pool.query(
        "UPDATE Matches SET Status = 'NotAccepted', AnsweredAt = CURRENT_TIMESTAMP WHERE MatchID = $1",
        [matchId],
      )
      assert.deepEqual((await home(a)).placement, { stage: 'NotMatched', companyName: null })
      await pool.query("UPDATE Matches SET Status = 'Accepted' WHERE MatchID = $1", [matchId])
      await pool.query(
        "INSERT INTO Placements (MatchID, StartDate, Outcome) VALUES ($1, $2::date, 'InInternship')",
        [matchId, today],
      )
      assert.deepEqual((await home(a)).placement, { stage: 'Working', companyName })
      await pool.query("UPDATE Placements SET Outcome = 'Kept' WHERE MatchID = $1", [matchId])
      assert.deepEqual((await home(a)).placement, { stage: 'Working', companyName })
      for (const outcome of ['Left', 'NotKept']) {
        await pool.query(
          'UPDATE Placements SET Outcome = $2, EndDate = StartDate WHERE MatchID = $1',
          [matchId, outcome],
        )
        assert.deepEqual((await home(a)).placement, { stage: 'Finished', companyName })
      }
      assert.deepEqual((await home(b)).placement, { stage: 'NotMatched', companyName: null })
    },
  )
})

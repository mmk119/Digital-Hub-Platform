import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import test from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'

test('Absence requests follow date rules and staff permissions', async (t) => {
  const server = await listen(app)
  const createdIds: number[] = []
  let cohortId: number | undefined
  let traineeId: number | undefined

  // Clean up test data.
  t.after(async () => {
    await server.close()

    try {
      await pool.query('DELETE FROM AbsenceRequests WHERE AbsenceRequestID = ANY($1::int[])', [
        createdIds,
      ])

      if (cohortId) {
        await pool.query('DELETE FROM AttendanceDays WHERE CohortID = $1', [cohortId])
        await pool.query('DELETE FROM Enrollments WHERE CohortID = $1', [cohortId])
        await pool.query('DELETE FROM CohortStaff WHERE CohortID = $1', [cohortId])
        await pool.query('DELETE FROM Cohorts WHERE CohortID = $1', [cohortId])
      }

      if (traineeId) {
        await pool.query('DELETE FROM Users WHERE UserID = $1', [traineeId])
      }
    } finally {
      await pool.end()
    }
  })

  // Calculate dates using Beirut time.
  const dates = await pool.query(`
    SELECT
      today::text AS "today",
      (today - 7)::text AS "sevenDaysAgo",
      (today - 8)::text AS "eightDaysAgo",
      (today + 1)::text AS "tomorrow"
    FROM (
      SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Beirut')::date AS today
    ) d
  `)

  const { today, sevenDaysAgo, eightDaysAgo, tomorrow } = dates.rows[0]

  // Create an isolated test cohort.
  const cohort = await pool.query<{ id: number }>(
    `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
     VALUES ($1, 1, $2::date - 10, $2::date + 10, 'InTraining')
     RETURNING CohortID AS id`,
    [randomInt(1000000, 2000000000), today],
  )

  cohortId = cohort.rows[0].id

  // Assign Rim as the lead trainer.
  await pool.query(
    `INSERT INTO CohortStaff (CohortID, TrackID, UserID, Position)
     VALUES ($1, 1, 3, 'Lead')`,
    [cohortId],
  )

  // Create a test trainee.
  const trainee = await pool.query<{ id: number }>(
    `INSERT INTO Users (FullName, Email, PasswordHash, Role)
     VALUES ($1, $2, 'disabled', 'Trainee')
     RETURNING UserID AS id`,
    ['Test Trainee', randomUUID() + '@example.test'],
  )

  traineeId = trainee.rows[0].id

  // Enroll the trainee in the test cohort.
  // Keep the test trainee out of matching and placement results.
  await pool.query(
    `INSERT INTO Enrollments
       (TraineeID, CohortID, JoinedAt, LeftAt, Status)
     VALUES ($1, $2, $3::date - 10, $3::date + 10, 'Dropped')`,
    [traineeId, cohortId, today],
  )

  // Create an absence request as a trainee.
  const createRequest = async (
    startDate: string,
    endDate: string,
    reason = 'I have a medical appointment.',
  ) => {
    const response = await fetch(server.baseUrl + '/api/me/absence-requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Dev-User-Id': String(traineeId),
      },
      body: JSON.stringify({
        startDate,
        endDate,
        reason,
      }),
    })

    if (response.status === 201) {
      const { data } = await response.clone().json()
      createdIds.push(data.id)
    }

    return response
  }

  // Approve or reject an absence request.
  const reviewRequest = (id: number, status: 'Approved' | 'Rejected', userId = 3) =>
    fetch(server.baseUrl + '/api/absence-requests/' + id, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Dev-User-Id': String(userId),
      },
      body: JSON.stringify({ status }),
    })

  async function expectInvalid(response: Response, field: string, message: string) {
    assert.equal(response.status, 400)
    const body = await response.json()
    assert.equal(body.details[0].field, field)
    assert.equal(body.details[0].message, message)
  }

  await t.test('Rejects an absence request starting 8 days ago', async () => {
    const response = await createRequest(eightDaysAgo, today)

    assert.equal(response.status, 400)

    const body = await response.json()

    assert.equal(body.details[0].field, 'startDate')
    assert.equal(body.details[0].message, 'You can request an absence for the last 7 days at most.')
  })

  await t.test('Accepts an absence request starting 7 days ago', async () => {
    const response = await createRequest(sevenDaysAgo, today)

    assert.equal(response.status, 201)

    const { data } = await response.json()

    assert.equal(data.status, 'Pending')
  })

  await t.test('Rejects an end date before the start date', async () => {
    const response = await createRequest(tomorrow, today)

    await expectInvalid(response, 'endDate', 'End date must be on or after start date.')
  })

  await t.test('Rejects reasons shorter than 10 characters', async () => {
    const response = await createRequest(today, today, 'Sick')

    await expectInvalid(response, 'reason', 'Write a reason of 10 to 500 characters.')
  })

  await t.test('Rejects reasons longer than 500 characters', async () => {
    const response = await createRequest(today, today, 'a'.repeat(501))

    await expectInvalid(response, 'reason', 'Write a reason of 10 to 500 characters.')
  })

  await t.test('Rejects an invalid cohort filter', async () => {
    const response = await fetch(server.baseUrl + '/api/absence-requests?cohortId=abc', {
      headers: { 'X-Dev-User-Id': '3' },
    })

    await expectInvalid(response, 'cohortId', 'Choose a cohort from the list.')
  })

  await t.test('Rejects Pending as a review decision', async () => {
    const created = await createRequest(today, today)

    assert.equal(created.status, 201)

    const { data } = await created.json()

    const response = await fetch(server.baseUrl + '/api/absence-requests/' + data.id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Dev-User-Id': '3' },
      body: JSON.stringify({ status: 'Pending' }),
    })

    await expectInvalid(response, 'status', 'Choose Approved or Rejected.')
  })

  await t.test('Rejects a request entirely outside enrollment', async () => {
    const response = await createRequest('2099-01-01', '2099-12-31')

    await expectInvalid(response, 'startDate', 'Choose dates within your enrollment period.')
  })

  await t.test('Rejects a request that starts inside enrollment but ends after it', async () => {
    const response = await createRequest(today, '2099-12-31')

    await expectInvalid(response, 'startDate', 'Choose dates within your enrollment period.')
  })

  await t.test('Rejection leaves an existing Absent mark unchanged', async () => {
    const day = await pool.query(
      `INSERT INTO AttendanceDays (CohortID, AttendanceDate, TakenBy)
       VALUES ($1, $2::date - 4, 3)
       RETURNING AttendanceDayID AS id, AttendanceDate::text AS date`,
      [cohortId, today],
    )

    const { id, date } = day.rows[0]

    await pool.query(
      `INSERT INTO AttendanceRecords (AttendanceDayID, TraineeID, Status)
       VALUES ($1, $2, 'Absent')`,
      [id, traineeId],
    )

    const created = await createRequest(date, date)
    assert.equal(created.status, 201)

    const { data } = await created.json()

    const reviewed = await reviewRequest(data.id, 'Rejected')

    assert.equal(reviewed.status, 200)
    assert.equal((await reviewed.json()).data.status, 'Rejected')

    const saved = await pool.query(
      'SELECT Status, UpdatedBy FROM AttendanceRecords WHERE AttendanceDayID=$1 AND TraineeID=$2',
      [id, traineeId],
    )

    assert.deepEqual(saved.rows, [{ status: 'Absent', updatedby: null }])
  })

  await t.test('Only one of two simultaneous staff reviews succeeds', async () => {
    const created = await createRequest(tomorrow, tomorrow)

    assert.equal(created.status, 201)

    const { data } = await created.json()

    const [approval, rejection] = await Promise.all([
      reviewRequest(data.id, 'Approved', 3),
      reviewRequest(data.id, 'Rejected', 2),
    ])

    assert.deepEqual(
      [approval.status, rejection.status].sort((a, b) => a - b),
      [200, 409],
    )

    const saved = await pool.query(
      'SELECT Status, ReviewedBy, ReviewedAt FROM AbsenceRequests WHERE AbsenceRequestID=$1',
      [data.id],
    )

    const row = saved.rows[0]

    assert.equal(row.status, approval.status === 200 ? 'Approved' : 'Rejected')
    assert.equal(row.reviewedby, approval.status === 200 ? 3 : 2)
    assert.ok(row.reviewedat)
  })

  await t.test('An absence request can only be reviewed once', async () => {
    const created = await createRequest(today, today)
    assert.equal(created.status, 201)

    const { data } = await created.json()

    const firstReview = await reviewRequest(data.id, 'Rejected')
    assert.equal(firstReview.status, 200)

    const secondReview = await reviewRequest(data.id, 'Approved')
    assert.equal(secondReview.status, 409)
  })

  await t.test('Approval changes Absent to Excused and preserves Present and Late', async () => {
    const days = await pool.query(
      `INSERT INTO AttendanceDays (CohortID, AttendanceDate, Mode, TakenBy)
       VALUES
         ($1, $2::date - 2, 'Onsite', 3),
         ($1, $2::date - 1, 'Onsite', 3),
         ($1, $2::date, 'Onsite', 3)
       RETURNING AttendanceDayID AS id, AttendanceDate::text AS date`,
      [cohortId, today],
    )

    const sortedDays = days.rows.sort((a, b) => a.date.localeCompare(b.date))

    await pool.query(
      `INSERT INTO AttendanceRecords
       (AttendanceDayID, TraineeID, Status, ArrivalTime)
       VALUES
         ($1, $4, 'Absent', NULL),
         ($2, $4, 'Present', NULL),
         ($3, $4, 'Late', '09:10')`,
      [sortedDays[0].id, sortedDays[1].id, sortedDays[2].id, traineeId],
    )

    const created = await createRequest(sortedDays[0].date, today)
    assert.equal(created.status, 201)

    const { data } = await created.json()

    const approved = await reviewRequest(data.id, 'Approved')
    assert.equal(approved.status, 200)

    const { data: reviewed } = await approved.json()

    assert.equal(reviewed.status, 'Approved')
    assert.equal(reviewed.reviewedBy, 3)
    assert.equal(reviewed.reviewedByName, 'Rim Al Mahmoud')
    assert.ok(reviewed.reviewedAt)

    const records = await pool.query(
      `SELECT r.Status AS status, r.UpdatedBy AS "updatedBy"
       FROM AttendanceRecords r
       JOIN AttendanceDays d ON d.AttendanceDayID = r.AttendanceDayID
       WHERE d.CohortID = $1 AND r.TraineeID = $2
         AND d.AttendanceDate BETWEEN $3::date AND $4::date
       ORDER BY d.AttendanceDate`,
      [cohortId, traineeId, sortedDays[0].date, today],
    )

    assert.equal(records.rows[0].status, 'Excused')
    assert.equal(records.rows[0].updatedBy, 3)
    assert.equal(records.rows[1].status, 'Present')
    assert.equal(records.rows[2].status, 'Late')
  })

  await t.test('Approved absence appears as Excused before attendance is taken', async () => {
    const result = await pool.query('SELECT ($1::date - 3)::text AS date', [today])

    const date = result.rows[0].date

    const created = await createRequest(date, date)
    assert.equal(created.status, 201)

    const { data } = await created.json()

    const approved = await reviewRequest(data.id, 'Approved')
    assert.equal(approved.status, 200)

    const response = await fetch(
      server.baseUrl + '/api/cohorts/' + cohortId + '/attendance-days/' + date,
      {
        headers: { 'X-Dev-User-Id': '3' },
      },
    )

    assert.equal(response.status, 200)

    const { data: draft } = await response.json()

    assert.equal(draft.dayId, null)
    assert.equal(draft.records.length, 1)
    assert.equal(draft.records[0].traineeId, traineeId)
    assert.equal(draft.records[0].status, 'Excused')
  })

  await t.test('A trainer cannot review requests from another cohort', async () => {
    const created = await createRequest(today, today)
    assert.equal(created.status, 201)

    const { data } = await created.json()

    const response = await reviewRequest(data.id, 'Approved', 4)

    assert.equal(response.status, 404)
  })

  await t.test('A trainee cannot approve absence requests', async () => {
    const created = await createRequest(today, today)
    assert.equal(created.status, 201)

    const { data } = await created.json()

    const response = await reviewRequest(data.id, 'Approved', traineeId)

    assert.equal(response.status, 403)
  })

  await t.test('A trainee can only see their own requests', async () => {
    const response = await fetch(server.baseUrl + '/api/me/absence-requests', {
      headers: { 'X-Dev-User-Id': String(traineeId) },
    })

    assert.equal(response.status, 200)

    const { data } = await response.json()

    assert.ok(data.length > 0)

    for (const request of data) {
      assert.equal(request.traineeId, traineeId)
    }
  })

  await t.test('Staff can filter requests by status and cohort', async () => {
    const response = await fetch(
      server.baseUrl + '/api/absence-requests?status=Pending&cohortId=' + cohortId,
      {
        headers: { 'X-Dev-User-Id': '3' },
      },
    )

    assert.equal(response.status, 200)

    const { data } = await response.json()

    assert.ok(data.length > 0)

    for (const request of data) {
      assert.equal(request.status, 'Pending')
      assert.equal(request.cohortId, cohortId)
    }
  })

  await t.test('A trainer cannot see requests from another cohort', async () => {
    const response = await fetch(server.baseUrl + '/api/absence-requests?cohortId=' + cohortId, {
      headers: { 'X-Dev-User-Id': '4' },
    })

    assert.equal(response.status, 200)

    const { data } = await response.json()

    assert.deepEqual(data, [])
  })

  for (const staff of [
    { id: 1, role: 'Director' },
    { id: 2, role: 'Admin' },
  ]) {
    await t.test(`${staff.role} can view and review absence requests`, async () => {
      const created = await createRequest(today, today)
      assert.equal(created.status, 201)

      const { data: request } = await created.json()

      const response = await fetch(server.baseUrl + '/api/absence-requests?cohortId=' + cohortId, {
        headers: { 'X-Dev-User-Id': String(staff.id) },
      })

      assert.equal(response.status, 200)

      const { data } = await response.json()

      assert.ok(data.some((item: { id: number }) => item.id === request.id))

      const reviewed = await reviewRequest(request.id, 'Rejected', staff.id)

      assert.equal(reviewed.status, 200)

      const { data: result } = await reviewed.json()

      assert.equal(result.status, 'Rejected')
      assert.equal(result.reviewedBy, staff.id)
      assert.ok(result.reviewedAt)
    })
  }
})

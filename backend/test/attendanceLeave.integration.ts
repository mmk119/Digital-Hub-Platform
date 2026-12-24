// SCRUM-98: Excused only from an approved leave, checked with real requests on a cohort Rim takes
import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import test from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { lockLeaves } from '../src/modules/attendance/attendanceRepository'
import { clearRecentHolidays, listen } from './helpers'

type Row = {
  traineeId: number
  status: string | null
  arrivalTime: string | null
  approvedLeave: boolean
}

test('Excused comes only from an approved leave, and an approved trainee stays Excused', async (t) => {
  const server = await listen(app)
  await clearRecentHolidays(pool)
  const users: number[] = []
  let cohortId: number | undefined
  t.after(async () => {
    await server.close()
    try {
      if (cohortId) {
        await pool.query(
          'DELETE FROM AuditLogs WHERE Entity = $1 AND EntityID IN (SELECT AttendanceDayID FROM AttendanceDays WHERE CohortID = $2)',
          ['AttendanceDays', cohortId],
        )
        await pool.query('DELETE FROM AttendanceDays WHERE CohortID = $1', [cohortId])
        await pool.query('DELETE FROM Enrollments WHERE CohortID = $1', [cohortId])
        await pool.query('DELETE FROM CohortStaff WHERE CohortID = $1', [cohortId])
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
       (now() AT TIME ZONE 'Asia/Beirut')::date::text AS today`,
    [randomInt(1000000, 2000000000)],
  )
  cohortId = result.rows[0].id
  const date: string = result.rows[0].today
  await pool.query(
    "INSERT INTO CohortStaff (CohortID,TrackID,UserID,Position) VALUES ($1,1,3,'Lead')",
    [cohortId],
  )
  // Alex has no request, Bea an approved one for today, Cara a pending one for today
  for (const name of ['Alex', 'Bea', 'Cara']) {
    const user = await pool.query(
      `INSERT INTO Users (FullName, Email, PasswordHash, Role)
       VALUES ($1, $2, 'disabled', 'Trainee') RETURNING UserID AS id`,
      [name, randomUUID() + '@example.test'],
    )
    users.push(user.rows[0].id)
    await pool.query(
      'INSERT INTO Enrollments (TraineeID, CohortID, JoinedAt) VALUES ($1, $2, CURRENT_DATE-3)',
      [user.rows[0].id, cohortId],
    )
  }
  const [alex, bea, cara] = users
  const leave = (trainee: number, status: 'Approved' | 'Pending') =>
    pool.query<{ id: number }>(
      status === 'Approved'
        ? `INSERT INTO AbsenceRequests (TraineeID, StartDate, EndDate, Reason, Status, ReviewedBy, ReviewedAt)
           VALUES ($1, $2, $2, 'Family matter at home', 'Approved', 2, now())
           RETURNING AbsenceRequestID AS id`
        : `INSERT INTO AbsenceRequests (TraineeID, StartDate, EndDate, Reason)
           VALUES ($1, $2, $2, 'Family matter at home') RETURNING AbsenceRequestID AS id`,
      [trainee, date],
    )
  await leave(bea, 'Approved')
  const pending = (await leave(cara, 'Pending')).rows[0].id

  const call = (url: string, method = 'GET', body?: unknown, user = 3) =>
    fetch(server.baseUrl + '/api' + url, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Dev-User-Id': String(user) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  const path = `/cohorts/${cohortId}/attendance-days`
  const read = async () => (await (await call(`${path}/${date}`)).json()).data
  const rows = (records: Row[]) =>
    Object.fromEntries(
      records.map((r) => [r.traineeId, [r.status, r.arrivalTime, r.approvedLeave]]),
    )
  const sheet = (marks: Record<number, [string, string | null]>, mode = 'Onsite') => ({
    date,
    mode,
    records: [alex, bea, cara].map((traineeId) => ({
      traineeId,
      status: marks[traineeId][0],
      arrivalTime: marks[traineeId][1],
    })),
  })

  // The draft starts Bea as Excused and says she is on approved leave; a pending request doesn't
  const draft = await read()
  assert.deepEqual(rows(draft.records), {
    [alex]: [null, null, false],
    [bea]: ['Excused', null, true],
    [cara]: [null, null, false],
  })

  const valid = {
    [alex]: ['Late', '10:30'],
    [bea]: ['Excused', null],
    [cara]: ['Absent', null],
  } as Record<number, [string, string | null]>

  await t.test('Excused without an approved request gives 400 on its row', async () => {
    const response = await call(path, 'POST', sheet({ ...valid, [alex]: ['Excused', null] }))
    assert.equal(response.status, 400)
    const body = await response.json()
    assert.equal(body.error, 'Excused comes only from an approved absence request.')
    assert.deepEqual(body.details, [
      {
        field: 'records.0.status',
        message: 'Excused comes only from an approved absence request.',
      },
    ])
    // A pending request isn't enough either
    const pendingOnly = await call(path, 'POST', sheet({ ...valid, [cara]: ['Excused', null] }))
    assert.deepEqual((await pendingOnly.json()).details, [
      {
        field: 'records.2.status',
        message: 'Excused comes only from an approved absence request.',
      },
    ])
    assert.equal((await read()).dayId, null)
  })

  await t.test(
    'A trainee on approved leave can not be marked Present, Late or Absent',
    async () => {
      for (const mark of [
        ['Present', null],
        ['Late', '09:20'],
        ['Absent', null],
      ] as [string, string | null][]) {
        const response = await call(path, 'POST', sheet({ ...valid, [bea]: mark }))
        assert.equal(response.status, 400)
        assert.deepEqual((await response.json()).details, [
          {
            field: 'records.1.status',
            message: 'This trainee has an approved absence for this day.',
          },
        ])
      }
      // Two wrong rows: both are named, and nothing is saved
      const both = await call(
        path,
        'POST',
        sheet({ [alex]: ['Excused', null], [bea]: ['Present', null], [cara]: ['Absent', null] }),
      )
      const body = await both.json()
      assert.equal(body.error, 'Some marks need fixing. Check the marked rows.')
      assert.deepEqual(
        body.details.map((d: { field: string }) => d.field),
        ['records.0.status', 'records.1.status'],
      )
      assert.equal((await read()).dayId, null)
    },
  )

  let dayId = 0
  await t.test('A valid sheet saves, and the register shows the late arrival time', async () => {
    const response = await call(path, 'POST', sheet(valid))
    assert.equal(response.status, 201)
    const saved = (await response.json()).data
    dayId = saved.dayId
    assert.deepEqual(rows(saved.records), {
      [alex]: ['Late', '10:30', false],
      [bea]: ['Excused', null, true],
      [cara]: ['Absent', null, false],
    })
    const month = date.slice(0, 7)
    const register = (await (await call(`/cohorts/${cohortId}/register?month=${month}`)).json())
      .data
    const alexRow = register.trainees.find((r: { traineeId: number }) => r.traineeId === alex)
    assert.deepEqual(alexRow.arrivals, { [date]: '10:30' })
  })

  await t.test(
    'Approving a request after the sheet was saved locks that trainee as Excused',
    async () => {
      // A sheet being saved locks the day's requests, so an approval at that moment waits for it
      const saving = await pool.connect()
      await saving.query('BEGIN')
      await lockLeaves(saving, [alex, bea, cara], date)
      let settled = false
      const approving = call(
        `/absence-requests/${pending}`,
        'PATCH',
        { status: 'Approved' },
        1,
      ).then((response) => {
        settled = true
        return response
      })
      await new Promise((resolve) => setTimeout(resolve, 400))
      assert.equal(settled, false)
      await saving.query('COMMIT')
      saving.release()
      // The Director's approval goes through: Cara's Absent turns Excused (SCRUM-31)
      const approve = await approving
      assert.equal(approve.status, 200)
      assert.deepEqual(rows((await read()).records)[cara], ['Excused', null, true])
      // Changing her back is refused on her row; keeping her Excused saves
      const back = await call(
        `/attendance-days/${dayId}`,
        'PUT',
        sheet({ ...valid, [cara]: ['Absent', null] }),
      )
      assert.equal(back.status, 400)
      assert.deepEqual((await back.json()).details, [
        {
          field: 'records.2.status',
          message: 'This trainee has an approved absence for this day.',
        },
      ])
      const keep = await call(
        `/attendance-days/${dayId}`,
        'PUT',
        sheet({ ...valid, [cara]: ['Excused', null] }, 'Remote'),
      )
      assert.equal(keep.status, 200)
    },
  )

  await t.test('A mark saved before the approval may stay, but can not change', async () => {
    // Alex came at 10:30, then a request covering today was approved: his Late stays (SCRUM-31)
    await leave(alex, 'Approved')
    assert.deepEqual(rows((await read()).records)[alex], ['Late', '10:30', true])
    const now = { ...valid, [cara]: ['Excused', null] } as Record<number, [string, string | null]>
    // Sent back unchanged, with another change on the sheet: saves
    assert.equal((await call(`/attendance-days/${dayId}`, 'PUT', sheet(now, 'Onsite'))).status, 200)
    // Another time, or another mark: refused on his row
    for (const mark of [
      ['Late', '11:00'],
      ['Present', null],
      ['Absent', null],
    ] as [string, string | null][]) {
      const response = await call(
        `/attendance-days/${dayId}`,
        'PUT',
        sheet({ ...now, [alex]: mark }),
      )
      assert.equal(response.status, 400)
      assert.equal((await response.json()).details[0].field, 'records.0.status')
    }
    // Excused is allowed now that he has the approved leave
    assert.equal(
      (await call(`/attendance-days/${dayId}`, 'PUT', sheet({ ...now, [alex]: ['Excused', null] })))
        .status,
      200,
    )
    assert.deepEqual(rows((await read()).records)[alex], ['Excused', null, true])
  })
})

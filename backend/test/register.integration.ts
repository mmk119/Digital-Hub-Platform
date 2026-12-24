// Attendance register: isolated rows keep the expected percentage independent of the seed date.
import assert from 'node:assert/strict'
import { randomInt } from 'node:crypto'
import test from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'

test('Monthly register counts Present and Late over enrolled days and checks staff access', async (t) => {
  const server = await listen(app)
  const cohort = await pool.query(
    `INSERT INTO Cohorts (CohortNumber,TrackID,StartDate,EndDate,Status)
 VALUES ($1,1,'2026-11-01','2027-01-31','Closed') RETURNING CohortID AS id`,
    [randomInt(1000000, 2000000000)],
  )
  const id = cohort.rows[0].id
  t.after(async () => {
    await server.close()
    try {
      for (const table of ['AttendanceDays', 'Enrollments', 'CohortStaff', 'Cohorts']) {
        await pool.query('DELETE FROM ' + table + ' WHERE CohortID=$1', [id])
      }
    } finally {
      await pool.end()
    }
  })
  await pool.query(
    "INSERT INTO CohortStaff (CohortID,TrackID,UserID,Position) VALUES ($1,1,3,'Lead')",
    [id],
  )
  await pool.query(
    `INSERT INTO Enrollments (TraineeID,CohortID,JoinedAt,LeftAt,Status)
 VALUES (24,$1,'2026-11-01','2027-01-31','Graduated')`,
    [id],
  )
  await pool.query(
    `WITH inserted AS (
 INSERT INTO AttendanceDays (CohortID,AttendanceDate,Mode,TakenBy)
 SELECT $1,d, CASE WHEN d='2026-12-02' THEN 'Remote' ELSE 'Onsite' END::attendance_mode,3
 FROM unnest(ARRAY['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-31','2027-01-01']::date[]) d
 RETURNING AttendanceDayID,AttendanceDate)
 INSERT INTO AttendanceRecords (AttendanceDayID,TraineeID,Status,ArrivalTime)
 SELECT AttendanceDayID,24,CASE AttendanceDate WHEN '2026-12-02' THEN 'Late'
 WHEN '2026-12-03' THEN 'Excused' WHEN '2026-12-04' THEN 'Absent' ELSE 'Present' END::attendance_status,
 CASE WHEN AttendanceDate='2026-12-02' THEN TIME '09:15' END
 FROM inserted WHERE AttendanceDate <> '2026-12-31'`,
    [id],
  )
  const get = (month: string, user = 3) =>
    fetch(server.baseUrl + '/api/cohorts/' + id + '/register?month=' + month, {
      headers: { 'X-Dev-User-Id': String(user) },
    })
  const response = await get('2026-12')
  assert.equal(response.status, 200)
  const { data } = await response.json()
  assert.equal(data.days.length, 5)
  assert.deepEqual(data.days[1], { date: '2026-12-02', mode: 'Remote' })
  assert.equal(data.days[4].date, '2026-12-31')
  assert.equal(data.trainees.length, 1)
  // Present and Late are 2 of the 4 days that count: the excused day is left out, and the 31st
  // has no mark, so it counts as absent (SCRUM-104)
  assert.equal(data.trainees[0].rate, 50)
  assert.deepEqual(data.trainees[0].marks, {
    '2026-12-01': 'Present',
    '2026-12-02': 'Late',
    '2026-12-03': 'Excused',
    '2026-12-04': 'Absent',
  })
  // SCRUM-98: the arrival time of each Late day, for the cell's title
  assert.deepEqual(data.trainees[0].arrivals, { '2026-12-02': '09:15' })
  await t.test('a trainee who leaves mid-month keeps full credit for enrolled days', async () => {
    await pool.query(
      `UPDATE Enrollments SET JoinedAt='2026-12-02', LeftAt='2026-12-08', Status='Dropped'
       WHERE CohortID=$1 AND TraineeID=24`,
      [id],
    )
    await pool.query(
      `UPDATE AttendanceRecords a SET Status='Present', ArrivalTime=NULL
       FROM AttendanceDays d WHERE d.AttendanceDayID=a.AttendanceDayID AND d.CohortID=$1
         AND a.TraineeID=24 AND d.AttendanceDate IN ('2026-12-03','2026-12-04')`,
      [id],
    )
    const { data: partial } = await (await get('2026-12')).json()
    assert.deepEqual(partial.days, data.days)
    assert.equal(partial.trainees[0].rate, 100)
    assert.deepEqual(partial.trainees[0].marks, {
      '2026-12-02': 'Late',
      '2026-12-03': 'Present',
      '2026-12-04': 'Present',
    })
  })
  await t.test('includes both enrollment boundaries and keeps trainees with no days', async () => {
    await pool.query(
      `UPDATE Enrollments SET JoinedAt='2026-12-02', LeftAt='2026-12-02'
       WHERE CohortID=$1 AND TraineeID=24`,
      [id],
    )
    const { data: single } = await (await get('2026-12')).json()
    assert.deepEqual(single.trainees[0].marks, { '2026-12-02': 'Late' })
    assert.equal(single.trainees[0].rate, 100)
    await pool.query(
      `UPDATE Enrollments SET JoinedAt='2026-12-05', LeftAt='2026-12-08'
       WHERE CohortID=$1 AND TraineeID=24`,
      [id],
    )
    const { data: gap } = await (await get('2026-12')).json()
    assert.deepEqual(gap.trainees, [{ ...data.trainees[0], marks: {}, arrivals: {}, rate: null }])
  })
  const settings = await pool.query(
    "SELECT SettingValue FROM Settings WHERE SettingKey='min_attendance_rate'",
  )
  assert.equal(data.minRate, Number(settings.rows[0].settingvalue))
  const empty = await (await get('2026-10', 1)).json()
  assert.deepEqual(empty.data, { days: [], trainees: [], minRate: data.minRate })
  assert.equal((await get('2026-13')).status, 400)
  assert.equal((await get('2026-12', 10)).status, 403)
  assert.equal((await get('2026-12', 4)).status, 404)
})

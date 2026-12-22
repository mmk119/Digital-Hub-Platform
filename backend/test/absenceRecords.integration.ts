// Approval only changes saved absences inside the request.
import test from 'node:test'
import assert from 'node:assert/strict'
import { pool } from '../src/db/database'
import { fixture } from './absenceFixture'
test('Saved Absent becomes Excused, preserving Present, Late and dates outside', async (t) => {
  const { days, cohort, trainee, create, review } = await fixture(t)
  for (const [i, status] of ['Absent', 'Present', 'Late', 'Absent'].entries()) {
    await pool.query(
      `WITH d AS (INSERT INTO AttendanceDays(CohortID,AttendanceDate,Mode,TakenBy) VALUES($1,$2,'Onsite',3) RETURNING AttendanceDayID)
INSERT INTO AttendanceRecords(AttendanceDayID,TraineeID,Status,ArrivalTime) SELECT AttendanceDayID,$3,$4,$5 FROM d`,
      [cohort, days[i], trainee, status, status === 'Late' ? '09:30' : null],
    )
  }
  assert.equal((await review((await create(2)).data.id)).code, 200)
  const { rows } = await pool.query(
    'SELECT r.Status,r.UpdatedBy,r.UpdatedAt FROM AttendanceRecords r JOIN AttendanceDays d USING(AttendanceDayID) WHERE d.CohortID=$1 ORDER BY AttendanceDate DESC',
    [cohort],
  )
  assert.deepEqual(
    rows.map((r) => r.status),
    ['Excused', 'Present', 'Late', 'Absent'],
  )
  assert.equal(rows[0].updatedby, 3)
  assert.ok(rows[0].updatedat)
})

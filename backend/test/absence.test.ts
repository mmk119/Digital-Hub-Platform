// Strict request and review bodies.
import test from 'node:test'
import assert from 'node:assert/strict'
import { absenceBody, decisionBody } from '../src/modules/attendance/attendanceSchema'
test('Reason length after trimming and single day requests', () => {
  const dates = { startDate: '2026-12-22', endDate: '2026-12-22' }
  for (const n of [0, 9, 10, 500, 501])
    assert.equal(
      absenceBody.safeParse({ ...dates, reason: ' ' + 'a'.repeat(n) + ' ' }).success,
      n === 10 || n === 500,
    )
  assert.equal(
    absenceBody.safeParse({ ...dates, reason: 'Medical leave', traineeId: 99 }).success,
    false,
  )
  assert.equal(decisionBody.safeParse({ status: 'Pending' }).success, false)
  assert.equal(decisionBody.safeParse({ status: 'Rejected' }).success, true)
})

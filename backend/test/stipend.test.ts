import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculateStipend, dailyCents } from '../src/modules/stipend/stipendRules'
import type { StipendMark } from '../src/modules/stipend/stipendRules'

test('A full day is 750 cents, independent of onsite or remote mode', () => {
  assert.equal(dailyCents('Present', null), 750)
})

test('Late arrivals are prorated by minutes, rounded and capped', () => {
  for (const [time, cents] of [
    ['08:30', 750],
    ['09:00', 750],
    ['10:30', 589],
    ['11:00', 536],
    ['15:59', 2],
    ['16:00', 0],
    ['16:30', 0],
  ] as const) {
    assert.equal(dailyCents('Late', time), cents, time)
  }
  assert.equal(dailyCents('Late', null), 0)
})

test('Absent and Excused earn nothing', () => {
  assert.equal(dailyCents('Absent', null), 0)
  assert.equal(dailyCents('Excused', null), 0)
})

test('Round each day before summing and return the four attendance counts', () => {
  const marks: StipendMark[] = [
    { date: '2026-12-01', status: 'Present', arrivalTime: null },
    { date: '2026-12-02', status: 'Late', arrivalTime: '11:00' },
    { date: '2026-12-03', status: 'Late', arrivalTime: '11:00' },
    { date: '2026-12-04', status: 'Absent', arrivalTime: null },
    { date: '2026-12-05', status: 'Excused', arrivalTime: null },
  ]
  const result = calculateStipend('2026-12', marks)
  assert.deepEqual(result, {
    month: '2026-12',
    total: 18.22,
    fullDays: 1,
    lateDays: 2,
    absentDays: 1,
    excusedDays: 1,
    days: marks.map((mark, i) => ({ ...mark, amount: [7.5, 5.36, 5.36, 0, 0][i] })),
  })
})

test('A month without recorded attendance earns zero', () => {
  assert.deepEqual(calculateStipend('2026-12', []), {
    month: '2026-12',
    total: 0,
    fullDays: 0,
    lateDays: 0,
    absentDays: 0,
    excusedDays: 0,
    days: [],
  })
})

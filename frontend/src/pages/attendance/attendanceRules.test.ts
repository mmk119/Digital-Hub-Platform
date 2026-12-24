// SCRUM-98: how late a trainee is, counted from 9:00, and the register title for a Late mark.
import { expect, test } from 'vitest'
import { lateBy, markTitle } from './attendanceRules'

test('lateBy counts from 9:00 in hours and minutes', () => {
  expect(lateBy('09:05')).toBe('5m')
  expect(lateBy('10:30')).toBe('1h 30m')
  expect(lateBy('13:00')).toBe('4h')
  expect(lateBy('15:59')).toBe('6h 59m')
  // On time, early, empty or not a time: nothing
  expect(lateBy('09:00')).toBeNull()
  expect(lateBy('08:45')).toBeNull()
  expect(lateBy('')).toBeNull()
  expect(lateBy(null)).toBeNull()
  expect(lateBy('9:30')).toBeNull()
  expect(lateBy('24:00')).toBeNull()
})

test('markTitle adds the arrival time and how late, only for Late', () => {
  expect(markTitle('Late', '10:30')).toBe('Late, 10:30 (1h 30m)')
  expect(markTitle('Late', '08:50')).toBe('Late, 08:50')
  expect(markTitle('Late')).toBe('Late')
  expect(markTitle('Present', '10:30')).toBe('Present')
  expect(markTitle('Excused')).toBe('Excused')
})

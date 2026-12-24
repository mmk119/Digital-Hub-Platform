import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createTraineeSchema,
  listTraineesSchema,
  MATCHING_STATUSES,
  updateEnrollmentSchema,
} from '../src/modules/trainees/traineeSchema'
import { newTrainee } from './traineeFixtures'

test('A valid trainee passes and extra fields are rejected', () => {
  const input = newTrainee()
  assert.equal(createTraineeSchema.safeParse(input).success, true)
  assert.equal(createTraineeSchema.safeParse({ ...input, role: 'Admin' }).success, false)
})

test('Passwords must be nonblank, at least eight characters and at most 72 bytes', () => {
  const input = newTrainee()
  const accepts = (temporaryPassword: string) =>
    createTraineeSchema.safeParse({ ...input, temporaryPassword }).success
  assert.equal(accepts('a'.repeat(7)), false)
  assert.equal(accepts(' '.repeat(8)), false)
  assert.equal(accepts('a'.repeat(8)), true)
  assert.equal(accepts('é'.repeat(36)), true)
  assert.equal(accepts('é'.repeat(37)), false)
})

test('Empty fields get one clear message each', () => {
  const result = createTraineeSchema.safeParse({
    ...newTrainee(),
    fullName: ' ',
    temporaryPassword: '',
  })
  assert.equal(result.success, false)
  const messages = (field: string) =>
    result.error!.issues.filter((issue) => issue.path[0] === field).map((issue) => issue.message)
  assert.deepEqual(messages('fullName'), ['Full name is required.'])
  // Not "only spaces" too, which made no sense for an empty box
  assert.deepEqual(messages('temporaryPassword'), ['Use at least 8 characters.'])
})

test('Reject invalid dates, email addresses and cohort ids', () => {
  for (const change of [{ joinedAt: '2026-02-30' }, { email: 'bad' }, { cohortId: 0 }]) {
    assert.equal(createTraineeSchema.safeParse({ ...newTrainee(), ...change }).success, false)
  }
})

test('Query filters are optional and the cohort id becomes a number', () => {
  assert.equal(listTraineesSchema.safeParse({}).success, true)
  assert.equal(listTraineesSchema.parse({ cohortId: '4' }).cohortId, 4)
  assert.equal(listTraineesSchema.safeParse({ cohortId: '-1' }).success, false)
})

test('The list flags are the words true and false, and the status is one of the seven', () => {
  assert.deepEqual(listTraineesSchema.parse({ underMinimum: 'true', working: 'false' }), {
    underMinimum: true,
    working: false,
  })
  for (const value of ['yes', '1', 'TRUE', '']) {
    assert.equal(listTraineesSchema.safeParse({ underMinimum: value }).success, false, value)
    assert.equal(listTraineesSchema.safeParse({ working: value }).success, false, value)
  }
  for (const status of MATCHING_STATUSES) {
    assert.equal(listTraineesSchema.parse({ matchingStatus: status }).matchingStatus, status)
  }
  assert.equal(listTraineesSchema.safeParse({ matchingStatus: 'Hired' }).success, false)
})

test('Only the four enrollment statuses are accepted', () => {
  for (const status of ['Enrolled', 'InTraining', 'Graduated', 'Dropped']) {
    assert.equal(updateEnrollmentSchema.safeParse({ status }).success, true)
  }
  assert.equal(updateEnrollmentSchema.safeParse({ status: 'Active' }).success, false)
})

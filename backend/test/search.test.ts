import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  cohortNumberIn,
  likePattern,
  prefixPattern,
  searchQuerySchema,
} from '../src/modules/search/searchSchema'

test('The search text is trimmed and must be 2 to 100 characters, or a cohort number', () => {
  assert.deepEqual(searchQuerySchema.parse({ q: '  bil ' }), { q: 'bil' })
  assert.equal(searchQuerySchema.safeParse({ q: 'a' }).success, false)
  assert.deepEqual(searchQuerySchema.parse({ q: ' 4 ' }), { q: '4' })
  assert.equal(searchQuerySchema.safeParse({ q: '' }).success, false)
  assert.equal(searchQuerySchema.safeParse({ q: '   b  ' }).success, false)
  assert.equal(searchQuerySchema.safeParse({ q: 'x'.repeat(101) }).success, false)
  assert.equal(searchQuerySchema.safeParse({}).success, false)
  assert.equal(searchQuerySchema.safeParse({ q: ['bil', 'pay'] }).success, false)
  assert.equal(searchQuerySchema.safeParse({ q: 'bil', page: '2' }).success, false)
})

test('% and _ are searched as text, not as wildcards', () => {
  assert.equal(likePattern('bil'), '%bil%')
  assert.equal(likePattern('50%_off'), '%50\\%\\_off%')
  assert.equal(likePattern('a\\b'), '%a\\\\b%')
  assert.equal(prefixPattern('full'), 'full%')
  assert.equal(prefixPattern('%'), '\\%%')
})

test('"4", "cohort 4" and "Cohort 4" all mean cohort number 4', () => {
  assert.equal(cohortNumberIn('4'), 4)
  assert.equal(cohortNumberIn('cohort 4'), 4)
  assert.equal(cohortNumberIn('Cohort4'), 4)
  assert.equal(cohortNumberIn(' COHORT 12 '), 12)
  assert.equal(cohortNumberIn('cohort'), null)
  assert.equal(cohortNumberIn('4b'), null)
  assert.equal(cohortNumberIn('bilal'), null)
})

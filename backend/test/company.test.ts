import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseId, parseInput } from '../src/common/schemas'
import { HttpError } from '../src/errors/HttpError'
import { companyBodySchema, companyQuerySchema } from '../src/modules/companies/companySchema'

const validCompany = {
  companyName: 'Test Company',
  contactName: 'Ahmad Ali',
  contactEmail: 'ahmad@example.com',
}

test('Accepts a valid company body', () => {
  const result = parseInput(companyBodySchema, validCompany)

  assert.deepEqual(result, validCompany)
})

test('Trims company information and normalizes email', () => {
  const result = parseInput(companyBodySchema, {
    companyName: '  Test Company  ',
    contactName: '  Ahmad Ali  ',
    contactEmail: '  AHMAD@EXAMPLE.COM  ',
  })

  assert.deepEqual(result, validCompany)
})

test('Rejects a missing company name', () => {
  assert.throws(
    () =>
      parseInput(companyBodySchema, {
        contactName: 'Ahmad Ali',
        contactEmail: 'ahmad@example.com',
      }),
    HttpError,
  )
})

test('Rejects a missing contact name', () => {
  assert.throws(
    () =>
      parseInput(companyBodySchema, {
        companyName: 'Test Company',
        contactEmail: 'ahmad@example.com',
      }),
    HttpError,
  )
})

test('Rejects a missing contact email', () => {
  assert.throws(
    () =>
      parseInput(companyBodySchema, {
        companyName: 'Test Company',
        contactName: 'Ahmad Ali',
      }),
    HttpError,
  )
})

test('Rejects a null contact email', () => {
  assert.throws(
    () =>
      parseInput(companyBodySchema, {
        ...validCompany,
        contactEmail: null,
      }),
    HttpError,
  )
})

test('Rejects an empty contact email', () => {
  assert.throws(
    () =>
      parseInput(companyBodySchema, {
        ...validCompany,
        contactEmail: '',
      }),
    HttpError,
  )
})

test('Rejects an invalid contact email', () => {
  assert.throws(
    () =>
      parseInput(companyBodySchema, {
        ...validCompany,
        contactEmail: 'invalid-email',
      }),
    HttpError,
  )
})

test('Rejects an invalid contact phone', () => {
  assert.throws(
    () =>
      parseInput(companyBodySchema, {
        ...validCompany,
        contactPhone: 'abc123',
      }),
    HttpError,
  )
})

test('Rejects unknown company body fields', () => {
  assert.throws(
    () =>
      parseInput(companyBodySchema, {
        ...validCompany,
        createdBy: 1,
      }),
    HttpError,
  )
})

test('Accepts company search and field filters', () => {
  const result = parseInput(companyQuerySchema, {
    search: '  Cedar  ',
    field: '  Software house  ',
  })

  assert.deepEqual(result, {
    search: 'Cedar',
    field: 'Software house',
  })
})

test('Accepts an empty company query', () => {
  assert.deepEqual(parseInput(companyQuerySchema, {}), {})
})

test('Rejects unknown company query parameters', () => {
  assert.throws(() => parseInput(companyQuerySchema, { sort: 'name' }), HttpError)
})

test('Rejects an empty search value', () => {
  assert.throws(() => parseInput(companyQuerySchema, { search: '   ' }), HttpError)
})

test('Accepts a valid company id', () => {
  assert.equal(parseId('1'), 1)
})

test('Rejects invalid company ids', () => {
  for (const id of ['abc', '0', '-1', '1.5', '2147483648']) {
    assert.throws(() => parseId(id), HttpError)
  }
})

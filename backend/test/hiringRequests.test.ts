import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseInput } from '../src/common/schemas'
import { HttpError } from '../src/errors/HttpError'
import {
  hiringRequestBodySchema,
  hiringRequestQuerySchema,
  hiringRequestStatusSchema,
} from '../src/modules/companies/companySchema'
import type { HiringRequestStatus, HiringStatus } from '../src/modules/companies/companySchema'
import { canChangeHiringStatus } from '../src/modules/companies/companyService'

const validHiringRequest = {
  companyId: '3',
  roleTitle: 'Frontend Developer',
  developersNeeded: '2',
  deadline: '2026-12-30',
}

// Hiring request body validation.

test('Accepts a valid hiring request body and converts numeric fields', () => {
  const result = parseInput(hiringRequestBodySchema, validHiringRequest)

  assert.deepEqual(result, {
    companyId: 3,
    roleTitle: 'Frontend Developer',
    developersNeeded: 2,
    deadline: '2026-12-30',
  })
})

test('Trims the hiring request role title', () => {
  const result = parseInput(hiringRequestBodySchema, {
    ...validHiringRequest,
    roleTitle: '  Frontend Developer  ',
  })

  assert.equal(result.roleTitle, 'Frontend Developer')
})

test('Accepts a hiring request without a deadline', () => {
  const result = parseInput(hiringRequestBodySchema, {
    companyId: '3',
    roleTitle: 'Frontend Developer',
    developersNeeded: '2',
  })

  assert.deepEqual(result, {
    companyId: 3,
    roleTitle: 'Frontend Developer',
    developersNeeded: 2,
  })
})

test('Accepts the minimum number of developers', () => {
  const result = parseInput(hiringRequestBodySchema, {
    ...validHiringRequest,
    developersNeeded: '1',
  })

  assert.equal(result.developersNeeded, 1)
})

test('Accepts the maximum role title length', () => {
  const result = parseInput(hiringRequestBodySchema, {
    ...validHiringRequest,
    roleTitle: 'a'.repeat(150),
  })

  assert.equal(result.roleTitle.length, 150)
})

test('Rejects a missing company ID', () => {
  assert.throws(
    () =>
      parseInput(hiringRequestBodySchema, {
        roleTitle: 'Frontend Developer',
        developersNeeded: '2',
      }),
    HttpError,
  )
})

test('Rejects invalid company IDs', () => {
  for (const companyId of ['abc', '0', '-1', '1.5', '2147483648', '']) {
    assert.throws(
      () =>
        parseInput(hiringRequestBodySchema, {
          ...validHiringRequest,
          companyId,
        }),
      HttpError,
    )
  }
})

test('Rejects a missing role title', () => {
  assert.throws(
    () =>
      parseInput(hiringRequestBodySchema, {
        companyId: '3',
        developersNeeded: '2',
      }),
    HttpError,
  )
})

test('Rejects an empty or whitespace-only role title', () => {
  for (const roleTitle of ['', '   ']) {
    assert.throws(
      () =>
        parseInput(hiringRequestBodySchema, {
          ...validHiringRequest,
          roleTitle,
        }),
      HttpError,
    )
  }
})

test('Rejects a role title longer than 150 characters', () => {
  assert.throws(
    () =>
      parseInput(hiringRequestBodySchema, {
        ...validHiringRequest,
        roleTitle: 'a'.repeat(151),
      }),
    HttpError,
  )
})

test('Rejects a missing number of developers', () => {
  assert.throws(
    () =>
      parseInput(hiringRequestBodySchema, {
        companyId: '3',
        roleTitle: 'Frontend Developer',
      }),
    HttpError,
  )
})

test('Rejects zero developers', () => {
  assert.throws(
    () =>
      parseInput(hiringRequestBodySchema, {
        ...validHiringRequest,
        developersNeeded: '0',
      }),
    HttpError,
  )
})

test('Rejects negative developers', () => {
  assert.throws(
    () =>
      parseInput(hiringRequestBodySchema, {
        ...validHiringRequest,
        developersNeeded: '-2',
      }),
    HttpError,
  )
})

test('Rejects decimal developers', () => {
  assert.throws(
    () =>
      parseInput(hiringRequestBodySchema, {
        ...validHiringRequest,
        developersNeeded: '2.5',
      }),
    HttpError,
  )
})

test('Rejects non-numeric and out-of-range developer counts', () => {
  for (const developersNeeded of ['abc', '', '2147483648']) {
    assert.throws(
      () =>
        parseInput(hiringRequestBodySchema, {
          ...validHiringRequest,
          developersNeeded,
        }),
      HttpError,
    )
  }
})

test('Rejects invalid deadlines', () => {
  for (const deadline of ['2026-02-30', '30-12-2026', 'invalid-date', '']) {
    assert.throws(
      () =>
        parseInput(hiringRequestBodySchema, {
          ...validHiringRequest,
          deadline,
        }),
      HttpError,
    )
  }
})

test('Rejects a null deadline', () => {
  assert.throws(
    () =>
      parseInput(hiringRequestBodySchema, {
        ...validHiringRequest,
        deadline: null,
      }),
    HttpError,
  )
})

test('Rejects unknown hiring request body fields', () => {
  assert.throws(
    () =>
      parseInput(hiringRequestBodySchema, {
        ...validHiringRequest,
        createdBy: 1,
      }),
    HttpError,
  )
})

test('Rejects a status supplied during hiring request creation', () => {
  assert.throws(
    () =>
      parseInput(hiringRequestBodySchema, {
        ...validHiringRequest,
        status: 'Closed',
      }),
    HttpError,
  )
})

test('Rejects internal JD fields supplied by the client', () => {
  for (const field of ['jdFilePath']) {
    assert.throws(
      () =>
        parseInput(hiringRequestBodySchema, {
          ...validHiringRequest,
          [field]: 'client-controlled value',
        }),
      HttpError,
    )
  }
})

// Hiring request query validation.

test('Accepts an empty hiring request query', () => {
  assert.deepEqual(parseInput(hiringRequestQuerySchema, {}), {})
})

test('Accepts every valid hiring request status filter', () => {
  const statuses: HiringStatus[] = ['Open', 'Matching', 'Sent', 'Closed', 'Cancelled']

  for (const status of statuses) {
    assert.deepEqual(parseInput(hiringRequestQuerySchema, { status }), {
      status,
    })
  }
})

test('Accepts a company filter and converts it to a number', () => {
  assert.deepEqual(
    parseInput(hiringRequestQuerySchema, {
      companyId: '3',
    }),
    {
      companyId: 3,
    },
  )
})

test('Accepts combined hiring request filters', () => {
  assert.deepEqual(
    parseInput(hiringRequestQuerySchema, {
      status: 'Open',
      companyId: '3',
    }),
    {
      status: 'Open',
      companyId: 3,
    },
  )
})

test('Rejects invalid hiring request status filters', () => {
  for (const status of ['Pending', 'open', '']) {
    assert.throws(() => parseInput(hiringRequestQuerySchema, { status }), HttpError)
  }
})

test('Rejects invalid hiring request company filters', () => {
  for (const companyId of ['abc', '0', '-1', '1.5', '2147483648', '']) {
    assert.throws(() => parseInput(hiringRequestQuerySchema, { companyId }), HttpError)
  }
})

test('Rejects unknown hiring request query parameters', () => {
  assert.throws(
    () =>
      parseInput(hiringRequestQuerySchema, {
        sort: 'roleTitle',
      }),
    HttpError,
  )
})

// Hiring request status body validation.

test('Accepts Cancelled as a requested status', () => {
  assert.deepEqual(
    parseInput(hiringRequestStatusSchema, {
      status: 'Cancelled',
    }),
    {
      status: 'Cancelled',
    },
  )
})

test('Accepts Closed as a requested status', () => {
  assert.deepEqual(
    parseInput(hiringRequestStatusSchema, {
      status: 'Closed',
    }),
    {
      status: 'Closed',
    },
  )
})

test('Rejects statuses that cannot be set manually', () => {
  for (const status of ['Open', 'Matching', 'Sent', 'Pending', 'closed', '']) {
    assert.throws(() => parseInput(hiringRequestStatusSchema, { status }), HttpError)
  }
})

test('Rejects a missing requested status', () => {
  assert.throws(() => parseInput(hiringRequestStatusSchema, {}), HttpError)
})

test('Rejects unknown hiring request status body fields', () => {
  assert.throws(
    () =>
      parseInput(hiringRequestStatusSchema, {
        status: 'Cancelled',
        createdBy: 1,
      }),
    HttpError,
  )
})

// Hiring request status transition rules.

const transitions: {
  current: HiringStatus
  next: HiringRequestStatus['status']
  allowed: boolean
}[] = [
  { current: 'Open', next: 'Cancelled', allowed: true },
  { current: 'Open', next: 'Closed', allowed: false },
  { current: 'Matching', next: 'Cancelled', allowed: true },
  { current: 'Matching', next: 'Closed', allowed: false },
  { current: 'Sent', next: 'Cancelled', allowed: false },
  { current: 'Sent', next: 'Closed', allowed: true },
  { current: 'Closed', next: 'Cancelled', allowed: false },
  { current: 'Closed', next: 'Closed', allowed: false },
  { current: 'Cancelled', next: 'Cancelled', allowed: false },
  { current: 'Cancelled', next: 'Closed', allowed: false },
]

for (const { current, next, allowed } of transitions) {
  test(`${allowed ? 'Allows' : 'Rejects'} hiring request transition from ${current} to ${next}`, () => {
    assert.equal(canChangeHiringStatus(current, next), allowed)
  })
}

test('Accepts and trims a pasted job description', () => {
  const jdText = 'React, TypeScript and PostgreSQL developer with experience building REST APIs.'
  const result = parseInput(hiringRequestBodySchema, {
    ...validHiringRequest,
    jdText: '  ' + jdText + '  ',
  })
  assert.equal(result.jdText, jdText)
})

test('Rejects pasted job descriptions outside the allowed length', () => {
  for (const jdText of [' '.repeat(60), 'a'.repeat(49), 'a'.repeat(20001)]) {
    assert.throws(
      () => parseInput(hiringRequestBodySchema, { ...validHiringRequest, jdText }),
      HttpError,
    )
  }
  for (const jdText of ['a'.repeat(50), 'a'.repeat(20000)]) {
    assert.equal(
      parseInput(hiringRequestBodySchema, { ...validHiringRequest, jdText }).jdText,
      jdText,
    )
  }
})

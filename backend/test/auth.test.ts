import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { NextFunction, Request, Response } from 'express'
import { HttpError } from '../src/errors/HttpError'
import { requireRole, type AuthUser } from '../src/middleware/auth'

// Calls requireRole like Express would, and returns what happened
function runRole(user: AuthUser | undefined, ...roles: Parameters<typeof requireRole>): unknown {
  const req = { user } as Request
  let passed = false
  const next: NextFunction = () => {
    passed = true
  }

  try {
    requireRole(...roles)(req, {} as Response, next)
  } catch (error) {
    return error
  }

  return passed ? 'next' : 'stopped'
}

test('requireRole lets an allowed role through', () => {
  assert.equal(runRole({ id: 1, role: 'Director' }, 'Director', 'Admin'), 'next')
})

test('requireRole gives 403 to any other role', () => {
  const error = runRole({ id: 10, role: 'Trainee' }, 'Director', 'EmploymentOfficer')
  assert.ok(error instanceof HttpError)
  assert.equal(error.status, 403)
})

test('requireRole gives 401 when nobody is signed in', () => {
  const error = runRole(undefined, 'Director')
  assert.ok(error instanceof HttpError)
  assert.equal(error.status, 401)
})

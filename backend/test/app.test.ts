import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import express from 'express'
import { DatabaseError } from 'pg'
import { z } from 'zod'
import { paginationSchema, parseId, parseInput } from '../src/common/schemas'
import { HttpError } from '../src/errors/HttpError'
import { errorHandler } from '../src/middleware/errorHandler'
import { notFound } from '../src/middleware/notFound'
import { requestId } from '../src/middleware/requestId'
import { listen } from './helpers'

let baseUrl: string
let close: () => Promise<void>

// A small app with the same middleware as the real one, and routes that throw on purpose
before(async () => {
  const app = express()
  app.use(requestId)
  app.disable('x-powered-by')
  app.use(express.json({ limit: '50kb' }))

  app.post('/test/companies', (req, res) => {
    const schema = z.object({ companyName: z.string().trim().min(2), contactEmail: z.email() })
    res.status(201).json(parseInput(schema, req.body))
  })
  app.get('/test/companies/:id', (req, res) => {
    res.json({ id: parseId(req.params.id) })
  })
  app.get('/test/pagination', (req, res) => {
    res.json(parseInput(paginationSchema, req.query))
  })
  app.get('/test/forbidden', () => {
    throw new HttpError(403, "You don't have access to this.")
  })
  app.get('/test/duplicate-company', () => {
    const error = new DatabaseError('duplicate key value violates unique constraint', 0, 'error')
    error.code = '23505'
    error.constraint = 'companies_companyname_key'
    throw error
  })
  app.get('/test/attendance-taken', () => {
    const error = new DatabaseError('duplicate key', 0, 'error')
    error.code = '23505'
    error.constraint = 'attendancedays_cohortid_attendancedate_key'
    throw error
  })
  app.get('/test/late-without-time', () => {
    const error = new DatabaseError('check constraint', 0, 'error')
    error.code = '23514'
    error.constraint = 'chk_arrival_time'
    throw error
  })
  app.get('/test/missing-company', () => {
    const error = new DatabaseError('foreign key', 0, 'error')
    error.code = '23503'
    error.constraint = 'hiringrequests_companyid_fkey'
    error.detail = 'Key (companyid)=(999) is not present in table "companies".'
    throw error
  })
  app.get('/test/unexpected', () => {
    throw new Error('Sensitive internal information')
  })
  app.get('/test/async-error', async () => {
    throw new HttpError(404, 'Company not found.')
  })

  app.use(notFound)
  app.use(errorHandler)
  ;({ baseUrl, close } = await listen(app))
})

after(async () => {
  await close()
})

test('Valid body returns 201', async () => {
  const response = await fetch(`${baseUrl}/test/companies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ companyName: 'Cedar Code Studio', contactEmail: 'hr@cedarcode.test' }),
  })
  assert.equal(response.status, 201)
})

test('Invalid body returns 400 with the field details', async () => {
  const response = await fetch(`${baseUrl}/test/companies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ companyName: '', contactEmail: 'not an email' }),
  })
  const body = await response.json()

  assert.equal(response.status, 400)
  assert.equal(body.error, 'Validation failed.')
  assert.ok(body.details.some((detail: { field: string }) => detail.field === 'contactEmail'))
})

test('Broken JSON returns 400', async () => {
  const response = await fetch(`${baseUrl}/test/companies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"companyName":',
  })
  assert.equal(response.status, 400)
  assert.deepEqual(await response.json(), { error: 'Request body must be valid JSON.' })
})

test('A body over 50kb returns 413', async () => {
  const response = await fetch(`${baseUrl}/test/companies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ companyName: 'a'.repeat(60_000) }),
  })
  assert.equal(response.status, 413)
  await response.text()
})

test('Route ids must be positive integers', async () => {
  assert.equal((await fetch(`${baseUrl}/test/companies/15`)).status, 200)
  assert.equal((await fetch(`${baseUrl}/test/companies/abc`)).status, 400)
  assert.equal((await fetch(`${baseUrl}/test/companies/0`)).status, 400)
})

test('Pagination has defaults and turns strings into numbers', async () => {
  assert.deepEqual(await (await fetch(`${baseUrl}/test/pagination`)).json(), { page: 1, limit: 10 })
  assert.deepEqual(await (await fetch(`${baseUrl}/test/pagination?page=2&limit=20`)).json(), {
    page: 2,
    limit: 20,
  })
  assert.equal((await fetch(`${baseUrl}/test/pagination?limit=101`)).status, 400)
})

test('HttpError keeps its status and message', async () => {
  const response = await fetch(`${baseUrl}/test/forbidden`)
  assert.equal(response.status, 403)
  assert.deepEqual(await response.json(), { error: "You don't have access to this." })
})

test('A duplicate company name becomes 409 with a clear message', async () => {
  const response = await fetch(`${baseUrl}/test/duplicate-company`)
  assert.equal(response.status, 409)
  assert.deepEqual(await response.json(), { error: 'A company with this name already exists.' })
})

test('Taking attendance twice for the same day becomes 409', async () => {
  const response = await fetch(`${baseUrl}/test/attendance-taken`)
  assert.equal(response.status, 409)
  assert.deepEqual(await response.json(), { error: 'Attendance for this day is already taken.' })
})

test('A failed CHECK becomes 400 with its message', async () => {
  const response = await fetch(`${baseUrl}/test/late-without-time`)
  assert.equal(response.status, 400)
  assert.match((await response.json()).error, /Late needs an arrival time/)
})

test('A missing foreign key row becomes 404 with the entity name', async () => {
  const response = await fetch(`${baseUrl}/test/missing-company`)
  assert.equal(response.status, 404)
  assert.deepEqual(await response.json(), { error: 'Company not found.' })
})

test('Unexpected errors become a safe 500', async () => {
  const original = console.error
  console.error = () => undefined

  try {
    const response = await fetch(`${baseUrl}/test/unexpected`)
    assert.equal(response.status, 500)
    assert.deepEqual(await response.json(), { error: 'Internal server error.' })
  } finally {
    console.error = original
  }
})

test('Errors thrown in async routes reach the error handler', async () => {
  const response = await fetch(`${baseUrl}/test/async-error`)
  assert.equal(response.status, 404)
  assert.deepEqual(await response.json(), { error: 'Company not found.' })
})

test('Unknown routes return 404', async () => {
  const response = await fetch(`${baseUrl}/nope`)
  assert.equal(response.status, 404)
  assert.deepEqual(await response.json(), { error: 'Route not found.' })
})

test('Every response has a request id and no X-Powered-By', async () => {
  const response = await fetch(`${baseUrl}/test/forbidden`)
  assert.match(response.headers.get('X-Request-ID') ?? '', /^[0-9a-f-]{36}$/)
  assert.equal(response.headers.get('X-Powered-By'), null)
  await response.text()
})

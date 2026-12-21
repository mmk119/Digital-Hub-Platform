// Needs the database: docker compose up -d, then npm run db:reset
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import cookieParser from 'cookie-parser'
import express from 'express'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import {
  assertOwnData,
  isCohortStaff,
  isLeadTrainer,
  requireCohortStaff,
  requireLeadTrainer,
} from '../src/middleware/access'
import { requireAuth } from '../src/middleware/auth'
import { errorHandler } from '../src/middleware/errorHandler'
import { HttpError } from '../src/errors/HttpError'
import { hashRefreshToken } from '../src/modules/auth/authTokens'
import { listen } from './helpers'

// Seed people: 1 director, 2 admin, 3 lead trainer of every cohort, 4 trainer of cohorts 3 and 4,
// 9 employment officer, 10 and 12 trainees
let baseUrl: string
let close: () => Promise<void>
let testUrl: string
let closeTest: () => Promise<void>
const createdTokens: string[] = []
const cookies = new Map<string, string>()

// A small app that uses the new middleware, the same way a module route will
const testApp = express()
testApp.use(cookieParser())
testApp.get('/cohorts/:id', requireAuth, requireCohortStaff(), (_req, res) => {
  res.json({ data: 'ok' })
})
testApp.post('/matching', requireAuth, requireLeadTrainer, (_req, res) => {
  res.json({ data: 'ok' })
})
testApp.use(errorHandler)

before(async () => {
  ;({ baseUrl, close } = await listen(app))
  ;({ baseUrl: testUrl, close: closeTest } = await listen(testApp))
})

after(async () => {
  await pool.query('DELETE FROM RefreshTokens WHERE TokenHash = ANY($1)', [
    createdTokens.map(hashRefreshToken),
  ])
  await close()
  await closeTest()
  await pool.end()
})

// Signs in once per email with the real login, and keeps the cookies for the next calls
async function cookieFor(email: string): Promise<string> {
  const saved = cookies.get(email)
  if (saved) {
    return saved
  }

  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${email}@digitalhub.test`, password: 'Password123!' }),
  })
  assert.equal(response.status, 200, email)
  await response.text()

  const pairs = response.headers.getSetCookie().map((line) => line.split(';')[0])
  createdTokens.push(pairs.find((pair) => pair.startsWith('refreshToken='))!.split('=')[1])

  const cookie = pairs.join('; ')
  cookies.set(email, cookie)
  return cookie
}

async function call(url: string, email?: string, method = 'GET'): Promise<number> {
  const headers: Record<string, string> = email ? { Cookie: await cookieFor(email) } : {}
  const response = await fetch(url, { method, headers })
  await response.text()
  return response.status
}

test('No cookie gives 401', async () => {
  assert.equal(await call(`${baseUrl}/api/trainees`), 401)
  assert.equal(await call(`${baseUrl}/api/me/profile`), 401)
})

test('The wrong role gives 403 with the same message', async () => {
  const response = await fetch(`${baseUrl}/api/trainees`, {
    headers: { Cookie: await cookieFor('jeneen.aboulaila') },
  })

  assert.equal(response.status, 403)
  assert.equal((await response.json()).error, "You don't have access to this.")
  assert.equal(await call(`${baseUrl}/api/me/profile`, 'joseph.atallah'), 403)
})

test("A trainee asking for another trainee's data gets 404", async () => {
  assert.equal(await call(`${baseUrl}/api/trainees/10/cv`, 'jeneen.aboulaila'), 404)
  assert.throws(
    () => assertOwnData({ id: 12, role: 'Trainee' }, 10),
    (error) => error instanceof HttpError && error.status === 404,
  )
  assert.doesNotThrow(() => assertOwnData({ id: 12, role: 'Trainee' }, 12))
  assert.doesNotThrow(() => assertOwnData({ id: 1, role: 'Director' }, 10))
})

test('isCohortStaff knows which cohorts a trainer teaches', async () => {
  assert.equal(await isCohortStaff(4, 4), true)
  assert.equal(await isCohortStaff(4, 3), true)
  assert.equal(await isCohortStaff(4, 1), false)
  assert.equal(await isCohortStaff(1, 4), false)
})

test('isLeadTrainer is only true for a Lead in a cohort that is not closed', async () => {
  assert.equal(await isLeadTrainer(3), true)
  assert.equal(await isLeadTrainer(4), false)
  // Shaghig leads English in cohort 4, but cohort 4 is a Full stack cohort
  assert.equal(await isLeadTrainer(7), false)
  assert.equal(await isLeadTrainer(1), false)
})

test('requireCohortStaff: director and admin pass, a trainer only for their own cohort', async () => {
  assert.equal(await call(`${testUrl}/cohorts/1`, 'joseph.atallah'), 200)
  assert.equal(await call(`${testUrl}/cohorts/1`, 'razan.aata'), 200)
  assert.equal(await call(`${testUrl}/cohorts/4`, 'mohammad.dawi'), 200)
  assert.equal(await call(`${testUrl}/cohorts/1`, 'mohammad.dawi'), 404)
  assert.equal(await call(`${testUrl}/cohorts/4`, 'mona.yehia'), 403)
  assert.equal(await call(`${testUrl}/cohorts/4`, 'jeneen.aboulaila'), 403)
  assert.equal(await call(`${testUrl}/cohorts/abc`, 'joseph.atallah'), 400)
})

test('requireLeadTrainer: only the director and a lead trainer pass', async () => {
  assert.equal(await call(`${testUrl}/matching`, 'joseph.atallah', 'POST'), 200)
  assert.equal(await call(`${testUrl}/matching`, 'rim.almahmoud', 'POST'), 200)
  assert.equal(await call(`${testUrl}/matching`, 'mohammad.dawi', 'POST'), 403)
  assert.equal(await call(`${testUrl}/matching`, 'mona.yehia', 'POST'), 403)
  assert.equal(await call(`${testUrl}/matching`, undefined, 'POST'), 401)
})

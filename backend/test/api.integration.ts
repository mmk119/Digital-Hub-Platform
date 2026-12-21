// Needs the database: docker compose up -d, then npm run db:reset
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'

let baseUrl: string
let close: () => Promise<void>

// Seed users: 1 is the director, 10 a trainee, 43 a turned off trainee
const director = { 'X-Dev-User-Id': '1' }

before(async () => {
  ;({ baseUrl, close } = await listen(app))
})

after(async () => {
  await close()
  await pool.end()
})

test('GET /api/health returns 200 with the database time', async () => {
  const response = await fetch(`${baseUrl}/api/health`)
  const body = await response.json()

  assert.equal(response.status, 200)
  assert.equal(body.status, 'ok')
  assert.match(body.time, /^\d{4}-\d{2}-\d{2} /)
})

test('GET /api/tracks needs a user', async () => {
  const response = await fetch(`${baseUrl}/api/tracks`)
  assert.equal(response.status, 401)
  await response.text()
})

test('GET /api/tracks lists the 4 seeded tracks', async () => {
  const response = await fetch(`${baseUrl}/api/tracks`, { headers: director })
  const body = await response.json()

  assert.equal(response.status, 200)
  assert.deepEqual(
    body.data.map((track: { trackName: string }) => track.trackName),
    ['Full stack', 'Mobile development', 'English', 'Life skills'],
  )
})

test('GET /api/tracks?search= filters by name', async () => {
  const response = await fetch(`${baseUrl}/api/tracks?search=eng`, { headers: director })
  assert.deepEqual((await response.json()).data, [
    { trackId: 3, trackName: 'English', isCohortTrack: false },
  ])
})

test('GET /api/tracks refuses unknown query parameters', async () => {
  const response = await fetch(`${baseUrl}/api/tracks?sort=name`, { headers: director })
  assert.equal(response.status, 400)
  await response.text()
})

test('GET /api/tracks/:id returns 404 for an unknown track and 400 for a bad id', async () => {
  const missing = await fetch(`${baseUrl}/api/tracks/99`, { headers: director })
  const bad = await fetch(`${baseUrl}/api/tracks/abc`, { headers: director })

  assert.equal(missing.status, 404)
  assert.equal(bad.status, 400)
  await missing.text()
  await bad.text()
})

test('A turned off or unknown user gets 401', async () => {
  const inactive = await fetch(`${baseUrl}/api/tracks`, { headers: { 'X-Dev-User-Id': '43' } })
  const unknown = await fetch(`${baseUrl}/api/tracks`, { headers: { 'X-Dev-User-Id': '9999' } })

  assert.equal(inactive.status, 401)
  assert.equal(unknown.status, 401)
  await inactive.text()
  await unknown.text()
})

test('Swagger is served at /api/docs', async () => {
  const response = await fetch(`${baseUrl}/api/docs/`)
  assert.equal(response.status, 200)
  assert.match(await response.text(), /swagger/i)
})

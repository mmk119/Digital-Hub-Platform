import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'

let baseUrl: string
let close: () => Promise<void>
const prefix = `Answer Test ${randomUUID()}`
const users: number[] = []
const requests: number[] = []

before(async () => {
  const server = await listen(app)
  baseUrl = server.baseUrl + '/api'
  close = server.close
})

after(async () => {
  try {
    if (close) await close()
    await pool.query(
      'DELETE FROM Placements WHERE MatchID IN (SELECT MatchID FROM Matches WHERE HiringRequestID = ANY($1::int[]))',
      [requests],
    )
    await pool.query('DELETE FROM Matches WHERE HiringRequestID = ANY($1::int[])', [requests])
    await pool.query('DELETE FROM HiringRequests WHERE HiringRequestID = ANY($1::int[])', [
      requests,
    ])
    await pool.query('DELETE FROM Users WHERE UserID = ANY($1::int[])', [users])
  } finally {
    await pool.end()
  }
})

async function trainee() {
  const result = await pool.query<{ id: number }>(
    `INSERT INTO Users (FullName, Email, PasswordHash, Role) VALUES ($1, $2, 'unused-test-hash', 'Trainee') RETURNING UserID AS id`,
    [prefix, `${randomUUID()}@example.test`],
  )
  users.push(result.rows[0].id)
  return result.rows[0].id
}

async function hiringRequest() {
  const result = await pool.query<{ id: number }>(
    `INSERT INTO HiringRequests (CompanyID, RoleTitle, DevelopersNeeded, JdFilePath, Status, CreatedBy)
     VALUES (3, $1, 2, 'jds/test-fixture.pdf', 'Sent', 9) RETURNING HiringRequestID AS id`,
    [prefix],
  )
  requests.push(result.rows[0].id)
  return result.rows[0].id
}

async function addMatch(
  requestId: number,
  traineeId: number,
  status: 'Sent' | 'Suggested' | 'Removed' = 'Sent',
) {
  const result = await pool.query<{ id: number }>(
    `INSERT INTO Matches (HiringRequestID, TraineeID, Source, AddedBy, Status, SentAt)
     VALUES ($1, $2, 'Lead', 3, $3, CASE WHEN $3::match_status = 'Sent' THEN CURRENT_TIMESTAMP ELSE NULL END)
     RETURNING MatchID AS id`,
    [requestId, traineeId, status],
  )
  return result.rows[0].id
}

function request(url: string, user?: number, options: RequestInit = {}) {
  return fetch(baseUrl + url, {
    ...options,
    headers: {
      ...(user === undefined ? {} : { 'X-Dev-User-Id': String(user) }),
      ...options.headers,
    },
  })
}

function answer(id: number, body: unknown, user = 9) {
  return request(`/matches/${id}/answer`, user, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function expectStatus(response: Response, status: number) {
  const body = await response.json()
  assert.equal(response.status, status, JSON.stringify(body))
  return body
}

async function saved(id: number) {
  const result = await pool.query(
    `SELECT m.Status AS status, m.AnsweredAt::text AS "answeredAt", p.PlacementID AS "placementId",
            p.StartDate::text AS "startDate", p.Outcome AS outcome, hr.Status AS "requestStatus"
     FROM Matches m JOIN HiringRequests hr ON hr.HiringRequestID = m.HiringRequestID
     LEFT JOIN Placements p ON p.MatchID = m.MatchID WHERE m.MatchID = $1`,
    [id],
  )
  return result.rows[0]
}

const accepted = { answer: 'Accepted', startDate: '2026-12-24' }
const rejected = { answer: 'NotAccepted' }

test('Company answer endpoints enforce authentication and roles', async () => {
  await expectStatus(await request('/hiring-requests/1/sent-matches'), 401)
  await expectStatus(
    await request('/matches/1/answer', undefined, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rejected),
    }),
    401,
  )
  for (const user of [2, 3, 4, 12]) {
    await expectStatus(await request('/hiring-requests/1/sent-matches', user), 403)
    await expectStatus(await answer(1, rejected, user), 403)
  }
  for (const user of [1, 9]) {
    await expectStatus(await request('/hiring-requests/1/sent-matches', user), 200)
  }
})

test('Returns 404 for missing requests or matches and 400 for invalid IDs', async () => {
  await expectStatus(await request('/hiring-requests/2147483647/sent-matches', 9), 404)
  await expectStatus(await answer(2147483647, rejected), 404)
  await expectStatus(await request('/hiring-requests/abc/sent-matches', 9), 400)
  await expectStatus(await answer(0, rejected), 400)
})

test('Lists only sent or answered matches, creates placement, and closes after last answer', async () => {
  const id = await hiringRequest()
  const first = await addMatch(id, await trainee())
  const second = await addMatch(id, await trainee())
  const suggested = await addMatch(id, await trainee(), 'Suggested')
  const removed = await addMatch(id, await trainee(), 'Removed')
  const initial = await expectStatus(await request(`/hiring-requests/${id}/sent-matches`, 9), 200)
  assert.deepEqual(
    initial.data
      .map((row: { matchId: number }) => row.matchId)
      .sort((a: number, b: number) => a - b),
    [first, second],
  )
  for (const hidden of [suggested, removed]) await expectStatus(await answer(hidden, rejected), 409)
  await expectStatus(await answer(first, { answer: 'Accepted' }), 400)
  assert.equal((await saved(first)).status, 'Sent')
  const response = await expectStatus(await answer(first, accepted), 200)
  assert.equal(response.data.status, 'Accepted')
  assert.ok(response.data.placementId)
  const state = await saved(first)
  assert.equal(state.status, 'Accepted')
  assert.ok(state.answeredAt)
  assert.equal(state.startDate, accepted.startDate)
  assert.equal(state.outcome, 'InInternship')
  assert.equal(state.requestStatus, 'Sent')
  const duplicate = await expectStatus(await answer(first, rejected), 409)
  assert.equal(duplicate.error, 'This trainee was already answered.')
  assert.deepEqual(await saved(first), state)
  await expectStatus(await answer(second, rejected, 1), 200)
  const last = await saved(second)
  assert.equal(last.status, 'NotAccepted')
  assert.ok(last.answeredAt)
  assert.equal(last.placementId, null)
  assert.equal(last.requestStatus, 'Closed')
  const list = await expectStatus(await request(`/hiring-requests/${id}/sent-matches`, 9), 200)
  assert.deepEqual(list.data.map((row: { status: string }) => row.status).sort(), [
    'Accepted',
    'NotAccepted',
  ])
  const board = await expectStatus(await request('/placements/overview', 9), 200)
  assert.ok(board.data.working.items.some((row: { matchId: number }) => row.matchId === first))
  assert.ok(!board.data.matched.items.some((row: { matchId: number }) => row.matchId === first))
})

test('Concurrent acceptances for one trainee allow only one placement; rejection still works', async () => {
  const person = await trainee()
  const first = await addMatch(await hiringRequest(), person)
  const second = await addMatch(await hiringRequest(), person)
  const results = await Promise.all([answer(first, accepted), answer(second, accepted)])
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
  const winner = results[0].status === 200 ? first : second
  const loser = winner === first ? second : first
  const conflict = await results.find((r) => r.status === 409)!.json()
  assert.equal(conflict.error, 'This trainee already has an active placement.')
  await results.find((r) => r.status === 200)!.json()
  assert.equal((await saved(winner)).status, 'Accepted')
  const unchanged = await saved(loser)
  assert.equal(unchanged.status, 'Sent')
  assert.equal(unchanged.answeredAt, null)
  assert.equal(unchanged.placementId, null)
  assert.equal(unchanged.requestStatus, 'Sent')
  await expectStatus(await answer(loser, rejected), 200)
  assert.equal((await saved(loser)).status, 'NotAccepted')
})

test('Concurrent answers on one request close it when both are recorded', async () => {
  const id = await hiringRequest()
  const first = await addMatch(id, await trainee())
  const second = await addMatch(id, await trainee())
  const results = await Promise.all([answer(first, rejected), answer(second, rejected)])
  for (const result of results) await expectStatus(result, 200)
  assert.equal((await saved(first)).requestStatus, 'Closed')
  assert.equal((await saved(second)).requestStatus, 'Closed')
})

test('A finished placement uses the one internship chance', async () => {
  const person = await trainee()
  const first = await addMatch(await hiringRequest(), person)
  const second = await addMatch(await hiringRequest(), person)
  await expectStatus(await answer(first, accepted), 200)
  await pool.query(
    "UPDATE Placements SET Outcome = 'Left', EndDate = StartDate WHERE MatchID = $1",
    [first],
  )
  const conflict = await expectStatus(await answer(second, accepted), 409)
  assert.equal(conflict.error, 'This trainee has already had a placement.')
  assert.equal((await saved(second)).status, 'Sent')
  await expectStatus(await answer(second, rejected), 200)
})

test('Records company answers and placement changes in the audit log only after successful writes', async () => {
  const id = await hiringRequest()
  const first = await addMatch(id, await trainee())
  const second = await addMatch(id, await trainee())
  const result = await expectStatus(await answer(first, accepted), 200)
  const placementId: number = result.data.placementId
  assert.ok(placementId)
  await expectStatus(await answer(first, rejected), 409)
  await expectStatus(await answer(second, rejected, 1), 200)
  const changed = await request('/placements/' + placementId, 9, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ outcome: 'Kept' }),
  })
  await expectStatus(changed, 200)
  const logs = await pool.query(
    `SELECT UserID AS "userId", Action AS action, EntityID AS "entityId", Details AS details
       FROM AuditLogs
       WHERE (Entity = 'Matches' AND EntityID = ANY($1::int[]) AND Action = 'match.answer')
          OR (Entity = 'Placements' AND EntityID = $2 AND Action = 'placement.outcome')
       ORDER BY AuditLogID`,
    [[first, second], placementId],
  )
  assert.equal(logs.rows.length, 3)
  assert.deepEqual(
    logs.rows.map((log) => [log.userId, log.action, log.entityId]),
    [
      [9, 'match.answer', first],
      [1, 'match.answer', second],
      [9, 'placement.outcome', placementId],
    ],
  )
  assert.equal(logs.rows[0].details.answer, 'Accepted')
  assert.equal(logs.rows[0].details.placementId, placementId)
  assert.equal(logs.rows[1].details.answer, 'NotAccepted')
  assert.equal(logs.rows[2].details.previousOutcome, 'InInternship')
  assert.equal(logs.rows[2].details.outcome, 'Kept')
})

test('Blocks manual closure until every sent trainee has an answer', async () => {
  const id = await hiringRequest()
  const first = await addMatch(id, await trainee())
  const second = await addMatch(id, await trainee())
  const closeRequest = (user = 9) =>
    request('/hiring-requests/' + id + '/status', user, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Closed' }),
    })
  await expectStatus(await answer(first, accepted), 200)
  const before = await saved(second)
  for (const user of [1, 9]) {
    const refused = await expectStatus(await closeRequest(user), 409)
    assert.equal(
      refused.error,
      "Record the company's answer for every sent trainee before closing.",
    )
    assert.deepEqual(await saved(second), before)
  }
  const [closing, answering] = await Promise.all([closeRequest(), answer(second, rejected)])
  await expectStatus(closing, 409)
  await expectStatus(answering, 200)
  assert.equal((await saved(first)).requestStatus, 'Closed')
  assert.equal((await saved(second)).status, 'NotAccepted')
  assert.equal((await saved(second)).requestStatus, 'Closed')
})

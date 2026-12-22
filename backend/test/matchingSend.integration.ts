// SCRUM-36: the lead sends the final list to the employment officer, in one transaction.
// Needs the database: docker compose up -d, then npm run db:reset
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'

// Seed people: 1 director, 3 Rim (Full stack lead), 4 trainer (not lead), 7 Shaghig (English lead),
// 9 employment officer, 12 trainee. Trainees 13, 14, 16 and 17 can be matched.
const DIRECTOR = 1
const RIM = 3
const TRAINER = 4
const SHAGHIG = 7
const OFFICER = 9
const TRAINEE = 12

let baseUrl: string
let close: () => Promise<void>
// Every request and user this file makes, removed at the end
const requests: number[] = []
let staleTraineeId: number

before(async () => {
  ;({ baseUrl, close } = await listen(app))

  // A trainee who left: never matchable, so no other test's run can pick them
  const user = await pool.query<{ id: number }>(
    `INSERT INTO Users (FullName, Email, PasswordHash, Role, IsActive)
     VALUES ('Samir Gone', 'samir.gone@digitalhub.test', 'not-a-real-hash', 'Trainee', FALSE)
     RETURNING UserID AS id`,
  )
  staleTraineeId = user.rows[0].id
  await pool.query(
    `INSERT INTO Enrollments (TraineeID, CohortID, Status, JoinedAt)
     SELECT $1, CohortID, 'InTraining', '2026-10-15' FROM Cohorts WHERE CohortNumber = 4`,
    [staleTraineeId],
  )
})

after(async () => {
  await pool.query('DELETE FROM Matches WHERE HiringRequestID = ANY($1::int[])', [requests])
  await pool.query('DELETE FROM HiringRequests WHERE HiringRequestID = ANY($1::int[])', [requests])
  await pool.query('DELETE FROM Enrollments WHERE TraineeID = $1', [staleTraineeId])
  await pool.query('DELETE FROM Users WHERE UserID = $1', [staleTraineeId])
  await close()
  await pool.end()
})

// A request of our own, with the matches we need: [traineeId, source, status]
async function makeRequest(
  status: string,
  matches: [number, 'AI' | 'Lead', 'Suggested' | 'Removed'][] = [],
): Promise<number> {
  const created = await pool.query<{ id: number }>(
    `INSERT INTO HiringRequests (CompanyID, RoleTitle, DevelopersNeeded, JdFilePath, JdText, Status, CreatedBy)
     VALUES (8, 'Backend developer', 2, 'uploads/jds/matching-send-test.pdf',
             'Backend developer. Node.js and PostgreSQL.', $1, 9)
     RETURNING HiringRequestID AS id`,
    [status],
  )
  const id = created.rows[0].id
  requests.push(id)

  for (const [traineeId, source, matchStatus] of matches) {
    await pool.query(
      `INSERT INTO Matches (HiringRequestID, TraineeID, Source, AiScore, AiReason, AddedBy, Status)
       VALUES ($1, $2, $3::match_source, $4, $5, $6, $7::match_status)`,
      [
        id,
        traineeId,
        source,
        source === 'AI' ? 80 : null,
        source === 'AI' ? 'Node.js matches the JD.' : null,
        // The lead who ran the AI, or who added the trainee
        RIM,
        matchStatus,
      ],
    )
  }
  return id
}

async function send(requestId: number | string, asUser?: number) {
  const response = await fetch(`${baseUrl}/api/hiring-requests/${requestId}/matching/send`, {
    method: 'POST',
    headers: asUser ? { 'X-Dev-User-Id': String(asUser) } : {},
  })
  return { status: response.status, body: (await response.json()) as any }
}

async function saved(requestId: number) {
  const request = await pool.query<{ status: string }>(
    'SELECT Status AS status FROM HiringRequests WHERE HiringRequestID = $1',
    [requestId],
  )
  const matches = await pool.query<{ traineeId: number; status: string; sentAt: string | null }>(
    `SELECT TraineeID AS "traineeId", Status AS status, SentAt AS "sentAt"
     FROM Matches WHERE HiringRequestID = $1 ORDER BY TraineeID`,
    [requestId],
  )
  return { status: request.rows[0].status, matches: matches.rows }
}

test('Only the director and a lead trainer can send a list', async () => {
  const id = await makeRequest('Matching', [[13, 'AI', 'Suggested']])

  assert.equal((await send(id)).status, 401)
  for (const user of [TRAINER, SHAGHIG, OFFICER, TRAINEE]) {
    assert.equal((await send(id, user)).status, 403, `as ${user}`)
  }
  // Nothing was sent by the refused calls
  assert.equal((await saved(id)).status, 'Matching')

  assert.equal((await send(99999999, RIM)).status, 404)
  assert.equal((await send('abc', RIM)).status, 400)
})

test('Sending moves every Suggested trainee to Sent and the request to Sent, in one go', async () => {
  const id = await makeRequest('Matching', [
    [13, 'AI', 'Suggested'],
    [14, 'Lead', 'Suggested'],
    [16, 'AI', 'Removed'],
  ])

  const { status, body } = await send(id, RIM)
  assert.equal(status, 200, JSON.stringify(body))
  assert.equal(body.data.sent, 2)
  assert.equal(body.data.request.status, 'Sent')

  const byTrainee = new Map(
    body.data.matches.map((match: { traineeId: number }) => [match.traineeId, match]),
  ) as Map<number, { status: string; sentAt: string | null }>
  assert.equal(byTrainee.get(13)?.status, 'Sent')
  assert.equal(byTrainee.get(14)?.status, 'Sent')
  assert.ok(byTrainee.get(13)?.sentAt)
  // The removed trainee stays with the lead and is never sent
  assert.equal(byTrainee.get(16)?.status, 'Removed')
  assert.equal(byTrainee.get(16)?.sentAt, null)

  const db = await saved(id)
  assert.equal(db.status, 'Sent')
  const [first, second, removed] = db.matches
  assert.equal(first.status, 'Sent')
  assert.equal(second.status, 'Sent')
  // Same moment for the whole list
  assert.ok(first.sentAt)
  assert.equal(first.sentAt, second.sentAt)
  assert.equal(removed.status, 'Removed')
  assert.equal(removed.sentAt, null)
})

test('A list is sent once: sending again gives 409 and changes nothing', async () => {
  const id = await makeRequest('Matching', [[13, 'AI', 'Suggested']])
  assert.equal((await send(id, RIM)).status, 200)
  const before = await saved(id)

  const again = await send(id, RIM)
  assert.equal(again.status, 409)
  assert.equal(again.body.error, 'This list was already sent.')
  assert.deepEqual(await saved(id), before)
})

test('Two sends at the same moment: one wins, the other gets 409', async () => {
  const id = await makeRequest('Matching', [
    [13, 'AI', 'Suggested'],
    [17, 'Lead', 'Suggested'],
  ])

  const answers = await Promise.all([send(id, RIM), send(id, DIRECTOR)])
  assert.deepEqual(answers.map((answer) => answer.status).sort(), [200, 409])
  const winner = answers.find((answer) => answer.status === 200)
  assert.equal(winner?.body.data.sent, 2)
})

test('An empty list gives 400: nobody suggested, or everyone removed', async () => {
  const open = await makeRequest('Open')
  const empty = await send(open, RIM)
  assert.equal(empty.status, 400)
  assert.equal(empty.body.error, 'Add at least one trainee before sending.')
  assert.equal((await saved(open)).status, 'Open')

  const allRemoved = await makeRequest('Matching', [[13, 'AI', 'Removed']])
  const removed = await send(allRemoved, RIM)
  assert.equal(removed.status, 400)
  assert.equal(removed.body.error, 'Add at least one trainee before sending.')
  assert.equal((await saved(allRemoved)).status, 'Matching')
})

test('A closed or cancelled request is never sent', async () => {
  for (const status of ['Closed', 'Cancelled']) {
    const id = await makeRequest(status, [[13, 'AI', 'Suggested']])
    const answer = await send(id, RIM)
    assert.equal(answer.status, 409, status)
    assert.equal(
      answer.body.error,
      `This request is ${status.toLowerCase()}, so its list can't be sent.`,
    )
    assert.equal((await saved(id)).matches[0].status, 'Suggested')
  }
})

test("A trainee who can't be matched any more blocks the send, and nothing is sent", async () => {
  const id = await makeRequest('Matching', [
    [13, 'AI', 'Suggested'],
    [staleTraineeId, 'Lead', 'Suggested'],
  ])

  const blocked = await send(id, RIM)
  assert.equal(blocked.status, 409)
  assert.equal(
    blocked.body.error,
    "Samir Gone can't be matched any more: they got an internship or left the program. " +
      'Remove them before sending.',
  )
  const untouched = await saved(id)
  assert.equal(untouched.status, 'Matching')
  assert.ok(untouched.matches.every((match) => match.status === 'Suggested' && !match.sentAt))

  // Once the lead removes him, the rest of the list goes
  await pool.query(
    `UPDATE Matches SET Status = 'Removed' WHERE HiringRequestID = $1 AND TraineeID = $2`,
    [id, staleTraineeId],
  )
  const sent = await send(id, RIM)
  assert.equal(sent.status, 200)
  assert.equal(sent.body.data.sent, 1)
})

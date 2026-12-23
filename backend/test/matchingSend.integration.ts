// SCRUM-36: the lead sends the final list to the employment officer, in one transaction.
// Needs the database: docker compose up -d, then npm run db:reset
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'

// Seed people: 1 director, 3 Rim (Full stack lead), 4 trainer (not lead), 7 Shaghig (English lead),
// 9 employment officer, 12 trainee. The trainees sent here are our own (made in before), never seed
// trainees: the placement tests count the seed trainees at the same time, and a seed trainee sent
// for a moment would move from "Not matched" to "Matched" under their feet.
const DIRECTOR = 1
const RIM = 3
const TRAINER = 4
const SHAGHIG = 7
const OFFICER = 9
const TRAINEE = 12

const LIST_CHANGED = 'The list changed since you opened it. Check the names and send again.'

let baseUrl: string
let close: () => Promise<void>
// Every request and user this file makes, removed at the end
const requests: number[] = []
let staleTraineeId: number
// Four matchable trainees of our own, graduates of a closed cohort with no staff
let T1: number
let T2: number
let T3: number
let T4: number
let ownCohortId: number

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

  const cohort = await pool.query<{ id: number }>(
    `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
     SELECT 9101, TrackID, '2025-01-06', '2025-05-30', 'Closed' FROM Tracks
     WHERE TrackName = 'Full stack' RETURNING CohortID AS id`,
  )
  ownCohortId = cohort.rows[0].id
  const ids: number[] = []
  for (const name of ['One', 'Two', 'Three', 'Four']) {
    const trainee = await pool.query<{ id: number }>(
      `INSERT INTO Users (FullName, Email, PasswordHash, Role)
       VALUES ($1, $2, 'not-a-real-hash', 'Trainee') RETURNING UserID AS id`,
      [`Send Test ${name}`, `send.test.${name.toLowerCase()}@digitalhub.test`],
    )
    await pool.query(
      `INSERT INTO Enrollments (TraineeID, CohortID, Status, JoinedAt, LeftAt)
       VALUES ($1, $2, 'Graduated', '2025-01-06', '2025-05-30')`,
      [trainee.rows[0].id, ownCohortId],
    )
    ids.push(trainee.rows[0].id)
  }
  ;[T1, T2, T3, T4] = ids
})

after(async () => {
  await pool.query('DELETE FROM Matches WHERE HiringRequestID = ANY($1::int[])', [requests])
  await pool.query('DELETE FROM HiringRequests WHERE HiringRequestID = ANY($1::int[])', [requests])
  const own = [staleTraineeId, T1, T2, T3, T4]
  await pool.query('DELETE FROM Enrollments WHERE TraineeID = ANY($1::int[])', [own])
  await pool.query('DELETE FROM Users WHERE UserID = ANY($1::int[])', [own])
  await pool.query('DELETE FROM Cohorts WHERE CohortID = $1', [ownCohortId])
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

// The Suggested trainees now: what the dialog would show
async function suggestedIds(requestId: number): Promise<number[]> {
  const { rows } = await pool.query<{ id: number }>(
    `SELECT TraineeID AS id FROM Matches
     WHERE HiringRequestID = $1 AND Status = 'Suggested' ORDER BY TraineeID`,
    [requestId],
  )
  return rows.map((row) => row.id)
}

// Sends the list as the dialog does. body defaults to the trainees Suggested right now.
async function send(requestId: number | string, asUser?: number, body?: unknown) {
  const confirmed =
    body !== undefined
      ? body
      : { traineeIds: typeof requestId === 'number' ? await suggestedIds(requestId) : [T1] }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (asUser) headers['X-Dev-User-Id'] = String(asUser)

  const response = await fetch(`${baseUrl}/api/hiring-requests/${requestId}/matching/send`, {
    method: 'POST',
    headers,
    body: JSON.stringify(confirmed),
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
  const id = await makeRequest('Matching', [[T1, 'AI', 'Suggested']])

  assert.equal((await send(id)).status, 401)
  for (const user of [TRAINER, SHAGHIG, OFFICER, TRAINEE]) {
    assert.equal((await send(id, user)).status, 403, `as ${user}`)
  }
  // Nothing was sent by the refused calls
  assert.equal((await saved(id)).status, 'Matching')

  assert.equal((await send(99999999, RIM, { traineeIds: [T1] })).status, 404)
  assert.equal((await send('abc', RIM)).status, 400)
})

test('Sending moves every Suggested trainee to Sent and the request to Sent, in one go', async () => {
  const id = await makeRequest('Matching', [
    [T1, 'AI', 'Suggested'],
    [T2, 'Lead', 'Suggested'],
    [T3, 'AI', 'Removed'],
  ])

  const { status, body } = await send(id, RIM)
  assert.equal(status, 200, JSON.stringify(body))
  assert.equal(body.data.sent, 2)
  assert.equal(body.data.request.status, 'Sent')

  const byTrainee = new Map(
    body.data.matches.map((match: { traineeId: number }) => [match.traineeId, match]),
  ) as Map<number, { status: string; sentAt: string | null }>
  assert.equal(byTrainee.get(T1)?.status, 'Sent')
  assert.equal(byTrainee.get(T2)?.status, 'Sent')
  assert.ok(byTrainee.get(T1)?.sentAt)
  // The removed trainee stays with the lead and is never sent
  assert.equal(byTrainee.get(T3)?.status, 'Removed')
  assert.equal(byTrainee.get(T3)?.sentAt, null)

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
  const id = await makeRequest('Matching', [[T1, 'AI', 'Suggested']])
  assert.equal((await send(id, RIM)).status, 200)
  const before = await saved(id)

  // The same click again, with the same confirmed list
  const again = await send(id, RIM, { traineeIds: [T1] })
  assert.equal(again.status, 409)
  assert.equal(again.body.error, 'This list was already sent.')
  assert.deepEqual(await saved(id), before)
})

test('Two sends at the same moment: one wins, the other gets 409', async () => {
  const id = await makeRequest('Matching', [
    [T1, 'AI', 'Suggested'],
    [T4, 'Lead', 'Suggested'],
  ])

  // Both clicked Send list on the same dialog
  const confirmed = { traineeIds: await suggestedIds(id) }
  const answers = await Promise.all([send(id, RIM, confirmed), send(id, DIRECTOR, confirmed)])
  assert.deepEqual(answers.map((answer) => answer.status).sort(), [200, 409])
  const winner = answers.find((answer) => answer.status === 200)
  assert.equal(winner?.body.data.sent, 2)
})

test('Nobody Suggested any more (everyone removed meanwhile, or never any) gives 409', async () => {
  // The dialog confirmed one trainee, but the request has nobody, or another lead removed everyone
  const open = await makeRequest('Open')
  const empty = await send(open, RIM, { traineeIds: [T1] })
  assert.equal(empty.status, 409)
  assert.equal(empty.body.error, LIST_CHANGED)
  assert.equal((await saved(open)).status, 'Open')

  const allRemoved = await makeRequest('Matching', [[T1, 'AI', 'Removed']])
  const removed = await send(allRemoved, RIM, { traineeIds: [T1] })
  assert.equal(removed.status, 409)
  assert.equal(removed.body.error, LIST_CHANGED)
  const after = await saved(allRemoved)
  assert.equal(after.status, 'Matching')
  assert.equal(after.matches[0].status, 'Removed')
})

test('A closed or cancelled request is never sent', async () => {
  for (const status of ['Closed', 'Cancelled']) {
    const id = await makeRequest(status, [[T1, 'AI', 'Suggested']])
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
    [T1, 'AI', 'Suggested'],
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

test('The list changed after the dialog opened: added, removed or swapped gives 409', async () => {
  // [what the dialog showed, what is Suggested when Send list is clicked]
  const cases: [string, number[], number[]][] = [
    ['another trainee was added', [T1, T2], [T1, T2, T4]],
    ['a trainee was removed', [T1, T2, T4], [T1, T2]],
    ['a trainee was swapped, same count', [T1, T2], [T1, T4]],
  ]

  for (const [why, confirmed, now] of cases) {
    const id = await makeRequest(
      'Matching',
      now.map((traineeId) => [traineeId, 'AI', 'Suggested'] as [number, 'AI', 'Suggested']),
    )
    const before = await saved(id)

    const answer = await send(id, RIM, { traineeIds: confirmed })
    assert.equal(answer.status, 409, why)
    assert.equal(answer.body.error, LIST_CHANGED, why)
    // Nothing was sent
    assert.deepEqual(await saved(id), before, why)
  }

  // The same trainees in another order is the same list
  const id = await makeRequest('Matching', [
    [T1, 'AI', 'Suggested'],
    [T2, 'Lead', 'Suggested'],
  ])
  const answer = await send(id, RIM, { traineeIds: [T2, T1] })
  assert.equal(answer.status, 200)
  assert.equal(answer.body.data.sent, 2)
})

test('A bad traineeIds gives 400 and sends nothing', async () => {
  const id = await makeRequest('Matching', [[T1, 'AI', 'Suggested']])
  const bodies: [unknown, string][] = [
    [{}, 'traineeIds'],
    [{ traineeIds: [] }, 'traineeIds'],
    [{ traineeIds: '13' }, 'traineeIds'],
    [{ traineeIds: ['13'] }, 'traineeIds.0'],
    [{ traineeIds: [0] }, 'traineeIds.0'],
    [{ traineeIds: [1.5] }, 'traineeIds.0'],
    [{ traineeIds: [T1, T1] }, 'traineeIds'],
    [{ traineeIds: [T1], status: 'Sent' }, 'input'],
  ]

  for (const [body, field] of bodies) {
    const answer = await send(id, RIM, body)
    assert.equal(answer.status, 400, JSON.stringify(body).slice(0, 60))
    assert.equal(answer.body.details[0].field, field, JSON.stringify(body).slice(0, 60))
  }
  assert.equal((await saved(id)).status, 'Matching')
})

// An eligible trainee of our own: a graduate of a closed cohort with no staff
async function makeEligibleTrainee(email: string) {
  const cohort = await pool.query<{ id: number }>(
    `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
     SELECT (SELECT COALESCE(MAX(CohortNumber), 0) + 1 FROM Cohorts), TrackID,
            '2025-01-06', '2025-05-30', 'Closed'
     FROM Tracks WHERE TrackName = 'Full stack' RETURNING CohortID AS id`,
  )
  const user = await pool.query<{ id: number }>(
    `INSERT INTO Users (FullName, Email, PasswordHash, Role)
     VALUES ('Karim Racer', $1, 'not-a-real-hash', 'Trainee') RETURNING UserID AS id`,
    [email],
  )
  await pool.query(
    `INSERT INTO Enrollments (TraineeID, CohortID, Status, JoinedAt, LeftAt)
     VALUES ($1, $2, 'Graduated', '2025-01-06', '2025-05-30')`,
    [user.rows[0].id, cohort.rows[0].id],
  )
  return { traineeId: user.rows[0].id, cohortId: cohort.rows[0].id }
}

async function removeTrainee(traineeId: number, cohortId: number) {
  await pool.query('DELETE FROM Matches WHERE TraineeID = $1', [traineeId])
  await pool.query('DELETE FROM Enrollments WHERE TraineeID = $1', [traineeId])
  await pool.query('DELETE FROM Users WHERE UserID = $1', [traineeId])
  await pool.query('DELETE FROM Cohorts WHERE CohortID = $1', [cohortId])
}

// Waits until the send is blocked on a lock held by the test's own transaction
async function sendIsWaiting(): Promise<void> {
  for (let tries = 0; tries < 200; tries += 1) {
    const { rows } = await pool.query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM pg_stat_activity
       WHERE wait_event_type = 'Lock' AND query ILIKE '%FOR SHARE OF u%'`,
    )
    if (rows[0].n > 0) return
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  throw new Error('The send never waited for the lock')
}

test('A trainee turned off while the list is being sent: the send waits, then sends nothing', async () => {
  const { traineeId, cohortId } = await makeEligibleTrainee('karim.racer.off@digitalhub.test')
  const id = await makeRequest('Matching', [
    [T1, 'AI', 'Suggested'],
    [traineeId, 'Lead', 'Suggested'],
  ])
  const confirmed = await suggestedIds(id)
  const other = await pool.connect()

  try {
    // Someone turns the account off at the same moment, in a transaction not committed yet
    await other.query('BEGIN')
    await other.query('UPDATE Users SET IsActive = FALSE WHERE UserID = $1', [traineeId])

    const pending = send(id, RIM, { traineeIds: confirmed })
    await sendIsWaiting()
    await other.query('COMMIT')

    // The send saw the change once it got the lock, so the whole list stays as it was
    const answer = await pending
    assert.equal(answer.status, 409)
    assert.equal(
      answer.body.error,
      "Karim Racer can't be matched any more: they got an internship or left the program. " +
        'Remove them before sending.',
    )
    const after = await saved(id)
    assert.equal(after.status, 'Matching')
    assert.ok(after.matches.every((match) => match.status === 'Suggested' && !match.sentAt))
  } finally {
    other.release()
    await removeTrainee(traineeId, cohortId)
  }
})

test('A placement in progress for a trainee on the list: the send waits for it', async () => {
  const { traineeId, cohortId } = await makeEligibleTrainee('karim.racer.placed@digitalhub.test')
  const id = await makeRequest('Matching', [[traineeId, 'AI', 'Suggested']])
  const other = await pool.connect()

  try {
    // The placements module locks the trainee like this before it saves a placement
    await other.query('BEGIN')
    await other.query('SELECT UserID FROM Users WHERE UserID = $1 FOR UPDATE', [traineeId])

    let done = false
    const pending = send(id, RIM, { traineeIds: [traineeId] }).then((answer) => {
      done = true
      return answer
    })
    await sendIsWaiting()
    assert.equal(done, false, 'the send must wait while the placement is being saved')

    // The placement didn't happen, so the list goes
    await other.query('ROLLBACK')
    const answer = await pending
    assert.equal(answer.status, 200)
    assert.equal(answer.body.data.sent, 1)
  } finally {
    other.release()
    await removeTrainee(traineeId, cohortId)
  }
})

test('There is no limit on how many trainees a list sends (BRD)', async () => {
  // 101 confirmed ids that don't match the list: refused as a changed list (409), not as too many
  const id = await makeRequest('Matching', [[T1, 'AI', 'Suggested']])
  const many = Array.from({ length: 101 }, (_, index) => index + 1)
  const answer = await send(id, RIM, { traineeIds: many })
  assert.equal(answer.status, 409)
  assert.equal(answer.body.error, LIST_CHANGED)
})

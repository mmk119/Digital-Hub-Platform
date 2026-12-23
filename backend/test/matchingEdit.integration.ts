// SCRUM-35: the lead removes, puts back and adds trainees, and reads each one's CV.
// Needs the database: docker compose up -d, then npm run db:reset
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { copyFile, mkdir, readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { resolveStoredFile } from '../src/utils/upload'
import { listen } from './helpers'

// Seed people: 1 director, 3 Rim (Full stack lead), 4 trainer (not lead), 7 Shaghig (English lead),
// 9 employment officer, 12 trainee. Trainees 30, 37, 39, 44 and 45 had a placement; 43 dropped.
const DIRECTOR = 1
const RIM = 3
const TRAINER = 4
const SHAGHIG = 7
const OFFICER = 9
const TRAINEE = 12
const PLACED = 30
const DROPPED = 43
// Seed request 4 was sent to Tyre Tech Labs
const SENT_REQUEST = 4

let baseUrl: string
let close: () => Promise<void>
let requestId: number

before(async () => {
  ;({ baseUrl, close } = await listen(app))
  // Our own Open request, so the seed requests other tests read stay as they are
  const created = await pool.query<{ id: number }>(
    `INSERT INTO HiringRequests (CompanyID, RoleTitle, DevelopersNeeded, JdFilePath, JdText, Status, CreatedBy)
     VALUES (8, 'Full stack developer', 2, 'uploads/jds/matching-edit-test.pdf',
             'Full stack developer. React, Node.js and PostgreSQL.', 'Open', 9)
     RETURNING HiringRequestID AS id`,
  )
  requestId = created.rows[0].id
})

after(async () => {
  await pool.query('DELETE FROM Matches WHERE HiringRequestID = $1', [requestId])
  await pool.query('DELETE FROM HiringRequests WHERE HiringRequestID = $1', [requestId])
  await close()
  await pool.end()
})

async function call(method: string, path: string, asUser?: number, body?: unknown) {
  const headers: Record<string, string> = {}
  if (asUser) headers['X-Dev-User-Id'] = String(asUser)
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  const response = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { status: response.status, body: (await response.json()) as any }
}

const add = (traineeId: unknown, asUser = RIM, id = requestId) =>
  call('POST', `/hiring-requests/${id}/matches`, asUser, { traineeId })
const change = (matchId: number | string, status: unknown, asUser = RIM) =>
  call('PATCH', `/matches/${matchId}`, asUser, { status })

function rowOf(list: any, traineeId: number) {
  return list.matches.find((match: { traineeId: number }) => match.traineeId === traineeId)
}

test('Only the director and a lead trainer can edit the list or read the CV panel', async () => {
  const paths: [string, string, unknown?][] = [
    ['POST', `/hiring-requests/${requestId}/matches`, { traineeId: 10 }],
    ['PATCH', '/matches/1', { status: 'Removed' }],
    ['GET', `/hiring-requests/${requestId}/trainees`],
    ['GET', `/hiring-requests/${requestId}/trainees/10`],
  ]

  for (const [method, path, body] of paths) {
    assert.equal((await call(method, path, undefined, body)).status, 401, `${method} ${path}`)
    // A trainer who isn't lead, the English lead, the employment officer and a trainee
    for (const user of [TRAINER, SHAGHIG, OFFICER, TRAINEE]) {
      const { status } = await call(method, path, user, body)
      assert.equal(status, 403, `${method} ${path} as ${user}`)
    }
  }

  // The director can, even with no cohort of their own
  const { status } = await call('GET', `/hiring-requests/${requestId}/trainees`, DIRECTOR)
  assert.equal(status, 200)
})

test('Adding a trainee puts them on the list as added by the lead, and the request starts matching', async () => {
  const { status, body } = await add(10)

  assert.equal(status, 201, JSON.stringify(body))
  const row = rowOf(body.data, 10)
  assert.equal(row.source, 'Lead')
  assert.equal(row.status, 'Suggested')
  assert.equal(row.aiScore, null)
  assert.equal(row.aiReason, null)
  assert.ok(Array.isArray(row.skills))
  assert.equal(body.data.request.status, 'Matching')

  const saved = await pool.query<{ addedby: number }>(
    'SELECT AddedBy FROM Matches WHERE HiringRequestID = $1 AND TraineeID = 10',
    [requestId],
  )
  assert.equal(saved.rows[0].addedby, RIM)
})

test('A trainee is on a list once: adding them again gives 409', async () => {
  const { status, body } = await add(10)
  assert.equal(status, 409)
  assert.equal(body.error, 'This trainee is already on the list.')
})

test('Two adds of the same trainee at the same moment: one wins, the other gets 409', async () => {
  const answers = await Promise.all([add(11), add(11)])
  assert.deepEqual(answers.map((answer) => answer.status).sort(), [201, 409])

  const { rows } = await pool.query<{ n: number }>(
    'SELECT COUNT(*)::int AS n FROM Matches WHERE HiringRequestID = $1 AND TraineeID = 11',
    [requestId],
  )
  assert.equal(rows[0].n, 1)
})

test('Only active trainees in training or graduated, who never had an internship, can be added', async () => {
  const placed = await add(PLACED)
  assert.equal(placed.status, 400)
  assert.equal(
    placed.body.error,
    "This trainee already had an internship, so they can't be matched.",
  )

  // A dropped trainee with a closed account, a staff member and nobody all look the same
  for (const traineeId of [DROPPED, RIM, 99999999]) {
    const { status, body } = await add(traineeId)
    assert.equal(status, 404, String(traineeId))
    assert.equal(body.error, 'Trainee not found.')
  }
})

test('A bad body gives 400 on traineeId', async () => {
  for (const body of [{ traineeId: 'ten' }, { traineeId: 1.5 }, { traineeId: 0 }, {}]) {
    const answer = await call('POST', `/hiring-requests/${requestId}/matches`, RIM, body)
    assert.equal(answer.status, 400, JSON.stringify(body))
    assert.equal(answer.body.details[0].field, 'traineeId')
  }

  const extra = await call('POST', `/hiring-requests/${requestId}/matches`, RIM, {
    traineeId: 12,
    source: 'AI',
  })
  assert.equal(extra.status, 400)

  const badId = await call('POST', '/hiring-requests/abc/matches', RIM, { traineeId: 12 })
  assert.equal(badId.status, 400)

  const missing = await add(12, RIM, 99999999)
  assert.equal(missing.status, 404)
  assert.equal(missing.body.error, 'Hiring request not found.')
})

test('Remove, undo, and a double click that changes nothing', async () => {
  const { rows } = await pool.query<{ id: number }>(
    'SELECT MatchID AS id FROM Matches WHERE HiringRequestID = $1 AND TraineeID = 10',
    [requestId],
  )
  const matchId = rows[0].id

  const removed = await change(matchId, 'Removed')
  assert.equal(removed.status, 200, JSON.stringify(removed.body))
  assert.equal(rowOf(removed.body.data, 10).status, 'Removed')
  // Removed trainees go last
  assert.equal(removed.body.data.matches.at(-1).traineeId, 10)

  const again = await change(matchId, 'Removed')
  assert.equal(again.status, 200)
  assert.equal(rowOf(again.body.data, 10).status, 'Removed')

  // Adding a removed trainee points the lead to the Removed group
  const readd = await add(10)
  assert.equal(readd.status, 409)
  assert.equal(readd.body.error, 'This trainee is under Removed. Put them back from there.')

  const back = await change(matchId, 'Suggested')
  assert.equal(back.status, 200)
  assert.equal(rowOf(back.body.data, 10).status, 'Suggested')
  assert.equal(rowOf(back.body.data, 10).source, 'Lead')
})

test('A bad status or match id gives 400, an unknown match 404', async () => {
  for (const status of ['Sent', 'Accepted', '', null]) {
    const answer = await change(1, status)
    assert.equal(answer.status, 400, String(status))
    assert.equal(answer.body.details[0].field, 'status')
  }

  assert.equal((await change('abc', 'Removed')).status, 400)

  const unknown = await change(99999999, 'Removed')
  assert.equal(unknown.status, 404)
  assert.equal(unknown.body.error, 'Match not found.')
})

test('A trainee already sent to the company is locked', async () => {
  // A sent row on our open request, as if one trainee was sent earlier. Removed again at the end:
  // the placement tests count seed trainees at the same time, and a Sent row moves them.
  const { rows } = await pool.query<{ id: number }>(
    `INSERT INTO Matches (HiringRequestID, TraineeID, Source, AddedBy, Status, SentAt)
     VALUES ($1, 15, 'Lead', 3, 'Sent', CURRENT_TIMESTAMP) RETURNING MatchID AS id`,
    [requestId],
  )

  try {
    const { status, body } = await change(rows[0].id, 'Removed')
    assert.equal(status, 409)
    assert.equal(
      body.error,
      'This trainee was already sent to the company, so they stay on the list.',
    )

    const still = await pool.query<{ status: string }>(
      'SELECT Status FROM Matches WHERE MatchID = $1',
      [rows[0].id],
    )
    assert.equal(still.rows[0].status, 'Sent')
  } finally {
    await pool.query('DELETE FROM Matches WHERE MatchID = $1', [rows[0].id])
  }
})

test('Once the list is sent, nobody can be added or removed', async () => {
  const added = await add(12, RIM, SENT_REQUEST)
  assert.equal(added.status, 409)
  assert.equal(added.body.error, "This list was already sent, so it can't change.")

  // The trainee the lead removed before sending stays removed
  const removedBefore = await pool.query<{ id: number }>(
    `SELECT MatchID AS id FROM Matches WHERE HiringRequestID = $1 AND Status = 'Removed' LIMIT 1`,
    [SENT_REQUEST],
  )
  const answer = await change(removedBefore.rows[0].id, 'Suggested')
  assert.equal(answer.status, 409)
  assert.equal(answer.body.error, "This list was already sent, so it can't change.")
})

test('The add search lists matchable trainees who are not on this request, best first', async () => {
  const { status, body } = await call('GET', `/hiring-requests/${requestId}/trainees`, RIM)
  assert.equal(status, 200, JSON.stringify(body))

  const { trainees, total } = body.data
  assert.ok(trainees.length > 0)
  assert.ok(trainees.length <= 20)
  assert.ok(total >= trainees.length)

  const ids = trainees.map((trainee: { traineeId: number }) => trainee.traineeId)
  // On this request already (added, raced), had an internship, or dropped
  for (const hidden of [10, 11, PLACED, 37, 39, 44, 45, DROPPED]) {
    assert.equal(ids.includes(hidden), false, `trainee ${hidden} should not be listed`)
  }

  // Never sent first, then sent before, then waiting for another company
  const order = { A: 0, B: 1, C: 2 } as Record<string, number>
  const groups = trainees.map((trainee: { group: string }) => order[trainee.group])
  assert.deepEqual(
    groups,
    [...groups].sort((a, b) => a - b),
  )

  for (const trainee of trainees) {
    assert.ok(trainee.jdSkills.every((skill: string) => trainee.skills.includes(skill)))
    assert.equal('skillsText' in trainee, false)
  }
})

test('The add search finds by name or skill, and treats % as text', async () => {
  const byName = await call('GET', `/hiring-requests/${requestId}/trainees?search=jeneen`, RIM)
  assert.equal(byName.status, 200)
  assert.deepEqual(
    byName.body.data.trainees.map((trainee: { traineeId: number }) => trainee.traineeId),
    [TRAINEE],
  )

  const bySkill = await call('GET', `/hiring-requests/${requestId}/trainees?search=react`, RIM)
  assert.equal(bySkill.status, 200)
  assert.ok(bySkill.body.data.trainees.length > 0)
  for (const trainee of bySkill.body.data.trainees) {
    const text = `${trainee.fullName} ${trainee.skills.join(' ')}`.toLowerCase()
    assert.ok(text.includes('react'), trainee.fullName)
  }

  const wildcard = await call('GET', `/hiring-requests/${requestId}/trainees?search=%25`, RIM)
  assert.equal(wildcard.status, 200)
  assert.equal(wildcard.body.data.total, 0)

  const blank = await call('GET', `/hiring-requests/${requestId}/trainees?search=%20%20`, RIM)
  assert.equal(blank.status, 200)
  assert.ok(blank.body.data.total > 0)
})

test('The add search checks its query', async () => {
  const long = await call(
    'GET',
    `/hiring-requests/${requestId}/trainees?search=${'a'.repeat(101)}`,
    RIM,
  )
  assert.equal(long.status, 400)
  assert.equal(long.body.details[0].field, 'search')

  const unknown = await call('GET', `/hiring-requests/${requestId}/trainees?sort=name`, RIM)
  assert.equal(unknown.status, 400)

  const missing = await call('GET', '/hiring-requests/99999999/trainees', RIM)
  assert.equal(missing.status, 404)
})

test('The CV panel gets the profile, the CV text and the skills this JD names', async () => {
  const { status, body } = await call('GET', `/hiring-requests/${requestId}/trainees/10`, RIM)
  assert.equal(status, 200, JSON.stringify(body))

  const profile = body.data
  assert.equal(profile.traineeId, 10)
  assert.equal(typeof profile.fullName, 'string')
  assert.equal(typeof profile.email, 'string')
  assert.ok(Array.isArray(profile.skills))
  assert.ok(profile.jdSkills.every((skill: string) => profile.skills.includes(skill)))
  // Seed trainees have CV text but no PDF file
  assert.equal(typeof profile.cvText, 'string')
  assert.equal(profile.cvUrl, null)
  assert.equal('hasCvFile' in profile, false)
  assert.equal('skillsText' in profile, false)
  assert.equal(profile.cohortNumber !== undefined, true)

  // With a file, the panel links to Jeneen's CV route
  await pool.query(`UPDATE TraineeProfiles SET CvFilePath = 'cvs/test-cv.pdf' WHERE UserID = 20`)
  try {
    const withFile = await call('GET', `/hiring-requests/${requestId}/trainees/20`, RIM)
    assert.equal(withFile.body.data.cvUrl, `/api/hiring-requests/${requestId}/trainees/20/cv`)
  } finally {
    await pool.query('UPDATE TraineeProfiles SET CvFilePath = NULL WHERE UserID = 20')
  }
})

test('The CV panel answers 404 for staff, nobody, or an unknown request', async () => {
  for (const id of [RIM, 99999999]) {
    const { status, body } = await call('GET', `/hiring-requests/${requestId}/trainees/${id}`, RIM)
    assert.equal(status, 404)
    assert.equal(body.error, 'Trainee not found.')
  }

  const missing = await call('GET', '/hiring-requests/99999999/trainees/10', RIM)
  assert.equal(missing.status, 404)
  assert.equal(missing.body.error, 'Hiring request not found.')

  assert.equal((await call('GET', `/hiring-requests/${requestId}/trainees/abc`, RIM)).status, 400)
})

// The PDF itself, not JSON
async function getPdf(urlPath: string, asUser: number) {
  const response = await fetch(`${baseUrl}${urlPath}`, {
    headers: { 'X-Dev-User-Id': String(asUser) },
  })
  return response
}

test("The lead opens the CV of a graduated trainee from a cohort they don't teach", async () => {
  // Jeneen's review on PR #33: a closed cohort with no staff, and one graduated trainee in it
  const stored = `cvs/${randomUUID()}.pdf`
  const fixture = path.join(__dirname, 'fixtures', 'sample-cv.pdf')
  await mkdir(path.dirname(resolveStoredFile(stored)), { recursive: true })
  await copyFile(fixture, resolveStoredFile(stored))

  const cohort = await pool.query<{ id: number }>(
    `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
     SELECT 990, TrackID, '2025-01-06', '2025-05-30', 'Closed' FROM Tracks
     WHERE TrackName = 'Full stack' RETURNING CohortID AS id`,
  )
  const cohortId = cohort.rows[0].id
  const user = await pool.query<{ id: number }>(
    `INSERT INTO Users (FullName, Email, PasswordHash, Role)
     VALUES ('Nour Outsider', 'nour.outsider@digitalhub.test', 'not-a-real-hash', 'Trainee')
     RETURNING UserID AS id`,
  )
  const traineeId = user.rows[0].id

  try {
    await pool.query(
      `INSERT INTO TraineeProfiles (UserID, Skills, CvFilePath, CvText)
       VALUES ($1, 'React, Node.js', $2, 'Nour Outsider. React and Node.js.')`,
      [traineeId, stored],
    )
    await pool.query(
      `INSERT INTO Enrollments (TraineeID, CohortID, Status, JoinedAt, LeftAt)
       VALUES ($1, $2, 'Graduated', '2025-01-06', '2025-05-30')`,
      [traineeId, cohortId],
    )

    // The trainees module serves a trainer only the CVs of their own cohorts...
    const theirs = await getPdf(`/api/trainees/${traineeId}/cv`, RIM)
    assert.equal(theirs.status, 404)

    // ...but the lead can match her, so the panel links to the matching route
    const found = await call('GET', `/hiring-requests/${requestId}/trainees?search=outsider`, RIM)
    assert.deepEqual(
      found.body.data.trainees.map((trainee: { traineeId: number }) => trainee.traineeId),
      [traineeId],
    )
    const profile = await call('GET', `/hiring-requests/${requestId}/trainees/${traineeId}`, RIM)
    const cvUrl = `/api/hiring-requests/${requestId}/trainees/${traineeId}/cv`
    assert.equal(profile.body.data.cvUrl, cvUrl)

    const expected = await readFile(fixture)
    for (const asUser of [RIM, DIRECTOR]) {
      const response = await getPdf(cvUrl, asUser)
      assert.equal(response.status, 200, `as ${asUser}`)
      assert.equal(response.headers.get('content-type'), 'application/pdf')
      assert.match(response.headers.get('cache-control') ?? '', /no-store/)
      assert.match(response.headers.get('content-disposition') ?? '', /Nour Outsider CV\.pdf/)
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected)
    }

    // Same people as the rest of matching: a trainer who isn't lead and the officer can't
    for (const asUser of [TRAINER, OFFICER, TRAINEE]) {
      assert.equal((await getPdf(cvUrl, asUser)).status, 403, `as ${asUser}`)
    }

    // A path that leaves the cvs folder is never served
    await pool.query(`UPDATE TraineeProfiles SET CvFilePath = '../.env' WHERE UserID = $1`, [
      traineeId,
    ])
    const escaped = await getPdf(cvUrl, RIM)
    assert.equal(escaped.status, 404)
    assert.equal(((await escaped.json()) as { error: string }).error, 'CV not found.')
  } finally {
    await pool.query('DELETE FROM Enrollments WHERE TraineeID = $1', [traineeId])
    await pool.query('DELETE FROM Users WHERE UserID = $1', [traineeId])
    await pool.query('DELETE FROM Cohorts WHERE CohortID = $1', [cohortId])
    await rm(resolveStoredFile(stored), { force: true })
  }
})

test('The CV route answers 404 with no file, for staff, or for an unknown request', async () => {
  // Seed trainees have CV text but no PDF
  const noFile = await getPdf(`/api/hiring-requests/${requestId}/trainees/10/cv`, RIM)
  assert.equal(noFile.status, 404)
  assert.equal(((await noFile.json()) as { error: string }).error, 'CV not found.')

  const staff = await getPdf(`/api/hiring-requests/${requestId}/trainees/${RIM}/cv`, RIM)
  assert.equal(staff.status, 404)
  assert.equal(((await staff.json()) as { error: string }).error, 'Trainee not found.')

  const missing = await getPdf('/api/hiring-requests/99999999/trainees/10/cv', RIM)
  assert.equal(missing.status, 404)

  assert.equal((await getPdf(`/api/hiring-requests/${requestId}/trainees/abc/cv`, RIM)).status, 400)
})

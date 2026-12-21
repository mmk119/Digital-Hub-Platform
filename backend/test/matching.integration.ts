// Needs the database: docker compose up -d, then npm run db:reset
// The OpenAI call is replaced in every test, so these tests never use the network or a key.
import assert from 'node:assert/strict'
import { after, afterEach, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { matchingAi, type AiScore } from '../src/modules/matching/matchingAi'
import { matchingRepository } from '../src/modules/matching/matchingRepository'
import type { AnonymousProfile, Candidate } from '../src/modules/matching/matchingRules'
import { FALLBACK_MESSAGE, NOBODY_MESSAGE } from '../src/modules/matching/matchingService'
import { listen } from './helpers'

// Seed people: 1 director, 3 Rim (Full stack lead), 4 trainer (not lead), 7 Shaghig (English lead),
// 9 employment officer, 12 trainee. Seed trainees are 10 to 49.
const DIRECTOR = 1
const RIM = 3
const TRAINER = 4
const SHAGHIG = 7
const OFFICER = 9
const TRAINEE = 12
const LAST_SEED_TRAINEE = 49

let baseUrl: string
let close: () => Promise<void>
let requestId: number

const realScore = matchingAi.scoreProfiles
const realCandidates = matchingRepository.findCandidates.bind(matchingRepository)

// Other test files add and delete trainees at the same time: only seed trainees are matched here
function onlySeedTrainees(filter: (candidate: Candidate) => boolean = () => true) {
  matchingRepository.findCandidates = async (id: number) =>
    (await realCandidates(id)).filter(
      (candidate) => candidate.traineeId <= LAST_SEED_TRAINEE && filter(candidate),
    )
}

// The fake AI: 90 for everyone, except the scores given by T number
function fakeAi(scores: Record<string, number> = {}) {
  const seen: AnonymousProfile[][] = []
  matchingAi.scoreProfiles = async (_job, profiles): Promise<AiScore[]> => {
    seen.push(profiles)
    return profiles.map((profile) => ({
      id: profile.id,
      score: scores[profile.id] ?? 90,
      reason: `Fit for ${profile.id}.`,
    }))
  }
  return seen
}

before(async () => {
  ;({ baseUrl, close } = await listen(app))
  // Our own request, so the seed requests other tests read stay as they are
  const created = await pool.query<{ id: number }>(
    `INSERT INTO HiringRequests (CompanyID, RoleTitle, DevelopersNeeded, JdFilePath, JdText, Status, CreatedBy)
     VALUES (8, 'Frontend developer', 2, 'uploads/jds/matching-test.pdf',
             'Frontend developer. HTML, CSS, JavaScript and React.', 'Open', 9)
     RETURNING HiringRequestID AS id`,
  )
  requestId = created.rows[0].id
})

afterEach(() => {
  matchingAi.scoreProfiles = realScore
  matchingRepository.findCandidates = realCandidates
})

after(async () => {
  await pool.query('DELETE FROM Matches WHERE HiringRequestID = $1', [requestId])
  await pool.query('DELETE FROM HiringRequests WHERE HiringRequestID = $1', [requestId])
  await close()
  await pool.end()
})

async function call(method: string, path: string, asUser?: number) {
  const response = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: asUser ? { 'X-Dev-User-Id': String(asUser) } : {},
  })
  return { status: response.status, body: (await response.json()) as any }
}

const run = (asUser = RIM) => call('POST', `/hiring-requests/${requestId}/matching/run`, asUser)

test('Who can be matched: one internship each, active and not dropped', async () => {
  const candidates = await realCandidates(requestId)
  const byId = new Map(candidates.map((candidate) => [candidate.traineeId, candidate]))

  // Anyone who ever had a placement is out, whatever the outcome
  for (const placed of [30, 37, 39, 44, 45]) {
    assert.equal(byId.has(placed), false, `trainee ${placed} had a placement`)
  }
  // Iyad dropped and his account is off
  assert.equal(byId.has(43), false)

  assert.equal(byId.get(10)?.group, 'A')
  assert.equal(byId.get(10)?.trackName, 'Full stack')
  // Samer was sent before and not accepted
  assert.equal(byId.get(34)?.group, 'B')
  // Rasha waits for Tyre Tech Labs' answer
  assert.equal(byId.get(31)?.group, 'C')
  assert.equal(byId.get(31)?.waitingFor, 'Tyre Tech Labs')
  assert.equal(typeof byId.get(16)?.attendanceRate, 'number')
})

test('A run sends at most 20 anonymous profiles and saves the best (needed + 2)', async () => {
  onlySeedTrainees()
  const seen = fakeAi()

  const { status, body } = await run()

  assert.equal(status, 200, JSON.stringify(body))
  assert.equal(body.data.run.usedAi, true)
  assert.equal(body.data.run.message, null)
  assert.equal(body.data.run.candidates, 20)
  assert.equal(seen[0].length, 20)
  // The request needs 2, so 4 are saved
  assert.equal(body.data.run.suggested, 4)
  assert.equal(body.data.request.status, 'Matching')
  assert.equal(body.data.request.jdUrl, `/api/hiring-requests/${requestId}/jd`)
  assert.equal(body.data.matches.length, 4)

  for (const match of body.data.matches) {
    assert.equal(match.source, 'AI')
    assert.equal(match.status, 'Suggested')
    assert.equal(match.aiScore, 90)
    assert.match(match.aiReason, /^Fit for T\d+\.$/)
    // 25 trainees were never sent anywhere, so the AI read only that group
    assert.equal(match.group, 'A')
    // The card shows the trainee's skills, and the ones this JD names
    assert.ok(Array.isArray(match.skills))
    assert.ok(match.jdSkills.every((skill: string) => match.skills.includes(skill)))
    assert.ok(match.jdSkills.every((skill: string) => /html|css|javascript|react/i.test(skill)))
    assert.equal('skillsText' in match, false)
  }
  assert.ok(body.data.matches.some((match: { jdSkills: string[] }) => match.jdSkills.length > 0))

  // Nothing that names a trainee leaves our server
  const sent = JSON.stringify(seen[0])
  const people = await pool.query<{ fullname: string; email: string }>(
    `SELECT FullName, Email FROM Users WHERE Role = 'Trainee'`,
  )
  for (const person of people.rows) {
    assert.equal(sent.includes(person.fullname), false, person.fullname)
    assert.equal(sent.includes(person.email), false, person.email)
  }
  assert.doesNotMatch(sent, /traineeId|userId/)
})

test('The order: strong never sent, low attendance lower, sent before, then waiting elsewhere', async () => {
  // Mohammad (A), Jeneen (A), Bilal (A, 30% attendance), Samer (B), Rasha (C).
  // Needing 3 keeps all 5 (3 + 2), so the whole order shows.
  await pool.query('UPDATE HiringRequests SET DevelopersNeeded = 3 WHERE HiringRequestID = $1', [
    requestId,
  ])
  onlySeedTrainees((candidate) => [10, 12, 16, 34, 31].includes(candidate.traineeId))
  // The picked order is A, A, A, B, C, so T5 is Rasha: a weak fit, but she is last anyway
  fakeAi({ T5: 40 })

  const { body } = await run()
  const ids = body.data.matches.map((match: { traineeId: number }) => match.traineeId)

  assert.deepEqual(new Set(ids.slice(0, 2)), new Set([10, 12]))
  assert.deepEqual(ids.slice(2), [16, 34, 31])
  assert.equal(body.data.matches.at(-1).waitingFor, 'Tyre Tech Labs')

  // The same order comes back on a plain read
  const read = await call('GET', `/hiring-requests/${requestId}/matches`, RIM)
  assert.deepEqual(
    read.body.data.matches.map((match: { traineeId: number }) => match.traineeId),
    ids,
  )

  // With 2 needed, the 4 best stay and Rasha (waiting elsewhere, last) is left out
  await pool.query('UPDATE HiringRequests SET DevelopersNeeded = 2 WHERE HiringRequestID = $1', [
    requestId,
  ])
  const fewer = await run()
  assert.deepEqual(
    fewer.body.data.matches.map((match: { traineeId: number }) => match.traineeId),
    ids.slice(0, 4),
  )
})

test('Running again replaces AI suggestions and keeps the trainees the lead added or removed', async () => {
  // Lina added by the lead, Omar removed by the lead
  await pool.query(
    `INSERT INTO Matches (HiringRequestID, TraineeID, Source, AddedBy, Status)
     VALUES ($1, 13, 'Lead', 3, 'Suggested')
     ON CONFLICT (HiringRequestID, TraineeID) DO UPDATE SET Source = 'Lead', AiScore = NULL,
       AiReason = NULL, Status = 'Suggested'`,
    [requestId],
  )
  await pool.query(
    `INSERT INTO Matches (HiringRequestID, TraineeID, Source, AiScore, AiReason, AddedBy, Status)
     VALUES ($1, 14, 'AI', 70, 'Old reason.', 3, 'Removed')
     ON CONFLICT (HiringRequestID, TraineeID) DO UPDATE SET Status = 'Removed'`,
    [requestId],
  )

  onlySeedTrainees()
  const seen = fakeAi()
  const { body } = await run()

  const byId = new Map(
    body.data.matches.map((match: { traineeId: number }) => [match.traineeId, match]),
  )
  assert.equal((byId.get(13) as any).source, 'Lead')
  assert.equal((byId.get(14) as any).status, 'Removed')
  // 4 new suggestions, plus the lead's two rows, nobody twice
  assert.equal(body.data.matches.length, 6)
  assert.equal(seen[0].length, 20)
  assert.deepEqual(
    body.data.matches.slice(-2).map((match: { traineeId: number }) => match.traineeId),
    [13, 14],
  )

  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS n FROM Matches WHERE HiringRequestID = $1 AND Source = 'AI' AND Status = 'Suggested'`,
    [requestId],
  )
  assert.equal(rows[0].n, 4)
})

test('When the AI fails, the rules score the list and the page is told why', async () => {
  onlySeedTrainees()
  matchingAi.scoreProfiles = async () => {
    throw new Error('OpenAI answered 500: server error')
  }

  const { status, body } = await run()

  assert.equal(status, 200)
  assert.equal(body.data.run.usedAi, false)
  assert.equal(body.data.run.message, FALLBACK_MESSAGE)
  const suggestions = body.data.matches.filter(
    (match: { source: string; status: string }) =>
      match.source === 'AI' && match.status === 'Suggested',
  )
  assert.equal(suggestions.length, 4)
  for (const match of suggestions) {
    assert.match(match.aiReason, /^Rules only: /)
    assert.ok(match.aiScore >= 40 && match.aiScore <= 100)
  }
})

test('With nobody left to match, the run says so and keeps the lead rows', async () => {
  onlySeedTrainees(() => false)
  const seen = fakeAi()

  const { body } = await run()

  assert.equal(seen.length, 0, 'the AI is not called for an empty list')
  assert.equal(body.data.run.message, NOBODY_MESSAGE)
  assert.deepEqual(
    body.data.matches.map((match: { traineeId: number }) => match.traineeId),
    [13, 14],
  )
})

test('Only an Open or Matching request can be matched', async () => {
  fakeAi()
  for (const closed of ['Sent', 'Closed', 'Cancelled']) {
    await pool.query('UPDATE HiringRequests SET Status = $2 WHERE HiringRequestID = $1', [
      requestId,
      closed,
    ])
    const { status, body } = await run()
    assert.equal(status, 409)
    assert.equal(body.error, 'AI matching only runs for an Open or Matching request.')
  }

  // The list can still be read after it was sent
  assert.equal((await call('GET', `/hiring-requests/${requestId}/matches`, RIM)).status, 200)
  await pool.query(`UPDATE HiringRequests SET Status = 'Matching' WHERE HiringRequestID = $1`, [
    requestId,
  ])
})

test('Only the director and the lead on the cohort track can match or read the list', async () => {
  fakeAi()
  const path = `/hiring-requests/${requestId}/matches`

  assert.equal((await call('GET', path, DIRECTOR)).status, 200)
  assert.equal((await call('GET', path, RIM)).status, 200)

  for (const user of [TRAINER, SHAGHIG, OFFICER, TRAINEE]) {
    assert.equal((await call('GET', path, user)).status, 403, `GET as ${user}`)
    assert.equal((await run(user)).status, 403, `run as ${user}`)
  }

  assert.equal((await call('GET', path)).status, 401)
  assert.equal((await call('GET', '/hiring-requests/999999/matches', RIM)).status, 404)
  assert.equal((await call('POST', '/hiring-requests/999999/matching/run', RIM)).status, 404)
  assert.equal((await call('GET', '/hiring-requests/abc/matches', RIM)).status, 400)
})

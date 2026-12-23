// Who can open a trainee's CV: the trainee, the director and the admin, a trainer of the
// trainee's cohort, and the employment officer only once the trainee was sent to a company.
import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { deleteStoredFile } from '../src/utils/upload'
import { listen } from './helpers'

const DIRECTOR = 1
const ADMIN = 2
const LEAD = 3 // Rim, who is put on the test cohort
const OTHER_TRAINER = 4 // Mohammad Dawi, who is not
const OFFICER = 9
const OTHER_TRAINEE = 12

let baseUrl: string
let close: () => Promise<void>
let traineeId: number
let cohortId: number
let companyId: number
let requestId: number

before(async () => {
  ;({ baseUrl, close } = await listen(app))
  const user = await pool.query<{ id: number }>(
    `INSERT INTO Users (FullName, Email, PasswordHash, Role)
     VALUES ('CV Access Trainee', $1, 'disabled', 'Trainee') RETURNING UserID AS id`,
    [`cv-access-${randomUUID()}@example.test`],
  )
  traineeId = user.rows[0].id
  await pool.query('INSERT INTO TraineeProfiles (UserID) VALUES ($1)', [traineeId])
  const cohort = await pool.query<{ id: number }>(
    `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
     VALUES ($1, 1, '2026-01-01', '2026-06-01', 'Closed') RETURNING CohortID AS id`,
    [randomInt(1_000_000, 2_000_000_000)],
  )
  cohortId = cohort.rows[0].id
  await pool.query(
    `INSERT INTO Enrollments (TraineeID, CohortID, Status, JoinedAt, LeftAt)
     VALUES ($1, $2, 'Graduated', '2026-01-01', '2026-06-01')`,
    [traineeId, cohortId],
  )
  await pool.query(
    "INSERT INTO CohortStaff (CohortID, TrackID, UserID, Position) VALUES ($1, 1, $2, 'Lead')",
    [cohortId, LEAD],
  )
  const company = await pool.query<{ id: number }>(
    `INSERT INTO Companies (CompanyName, ContactName, CreatedBy)
     VALUES ($1, 'Test contact', $2) RETURNING CompanyID AS id`,
    [`CV Access Company ${randomUUID()}`, OFFICER],
  )
  companyId = company.rows[0].id
  const request = await pool.query<{ id: number }>(
    `INSERT INTO HiringRequests (CompanyID, RoleTitle, DevelopersNeeded, JdFilePath, Status, CreatedBy)
     VALUES ($1, 'Test role', 1, 'uploads/jds/test.pdf', 'Matching', $2)
     RETURNING HiringRequestID AS id`,
    [companyId, OFFICER],
  )
  requestId = request.rows[0].id

  // The director uploads a real CV for the trainee
  const form = new FormData()
  const pdf = await readFile(path.join(__dirname, 'fixtures', 'sample-cv.pdf'))
  form.append('cv', new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }), 'cv.pdf')
  const upload = await fetch(`${baseUrl}/api/trainees/${traineeId}/cv`, {
    method: 'POST',
    body: form,
    headers: { 'X-Dev-User-Id': String(DIRECTOR) },
  })
  assert.equal(upload.status, 200)
})

after(async () => {
  try {
    const cv = await pool.query<{ path: string | null }>(
      'SELECT CvFilePath AS path FROM TraineeProfiles WHERE UserID = $1',
      [traineeId],
    )
    await deleteStoredFile(cv.rows[0]?.path ?? null)
    await pool.query('DELETE FROM Matches WHERE HiringRequestID = $1', [requestId])
    await pool.query('DELETE FROM HiringRequests WHERE HiringRequestID = $1', [requestId])
    await pool.query('DELETE FROM Companies WHERE CompanyID = $1', [companyId])
    await pool.query('DELETE FROM CohortStaff WHERE CohortID = $1', [cohortId])
    await pool.query('DELETE FROM Enrollments WHERE CohortID = $1', [cohortId])
    await pool.query('DELETE FROM Cohorts WHERE CohortID = $1', [cohortId])
    await pool.query('DELETE FROM TraineeProfiles WHERE UserID = $1', [traineeId])
    await pool.query('DELETE FROM Users WHERE UserID = $1', [traineeId])
  } finally {
    await close()
    await pool.end()
  }
})

async function openCv(userId: number) {
  const response = await fetch(`${baseUrl}/api/trainees/${traineeId}/cv`, {
    headers: { 'X-Dev-User-Id': String(userId) },
  })
  const body = response.headers.get('content-type')?.startsWith('application/pdf')
    ? 'pdf'
    : ((await response.json()) as { error: string }).error
  return { status: response.status, body }
}

async function setMatch(status: 'Suggested' | 'Sent' | 'NotAccepted' | null) {
  await pool.query('DELETE FROM Matches WHERE HiringRequestID = $1', [requestId])
  if (status) {
    await pool.query(
      `INSERT INTO Matches (HiringRequestID, TraineeID, Source, AddedBy, Status, SentAt, AnsweredAt)
       VALUES ($1, $2, 'Lead', $3, $4,
               CASE WHEN $4::match_status = 'Suggested' THEN NULL ELSE CURRENT_TIMESTAMP END,
               CASE WHEN $4::match_status = 'NotAccepted' THEN CURRENT_TIMESTAMP END)`,
      [requestId, traineeId, LEAD, status],
    )
  }
}

test('The trainee, the director, the admin and a trainer of their cohort open the CV', async () => {
  for (const userId of [traineeId, DIRECTOR, ADMIN, LEAD]) {
    assert.deepEqual(await openCv(userId), { status: 200, body: 'pdf' }, `user ${userId}`)
  }
})

test('Another trainee and a trainer of another cohort get 404', async () => {
  for (const userId of [OTHER_TRAINEE, OTHER_TRAINER]) {
    assert.deepEqual(await openCv(userId), { status: 404, body: 'CV not found.' }, `user ${userId}`)
  }
})

test('The employment officer opens the CV only once the trainee was sent to a company', async () => {
  await setMatch(null)
  assert.deepEqual(await openCv(OFFICER), { status: 404, body: 'CV not found.' })

  // Suggested is still the lead's draft, not sent
  await setMatch('Suggested')
  assert.deepEqual(await openCv(OFFICER), { status: 404, body: 'CV not found.' })

  await setMatch('Sent')
  assert.deepEqual(await openCv(OFFICER), { status: 200, body: 'pdf' })

  // The company's answer doesn't take it away: the trainee was sent
  await setMatch('NotAccepted')
  assert.deepEqual(await openCv(OFFICER), { status: 200, body: 'pdf' })
})

test('The employment officer still cannot upload a CV for a trainee', async () => {
  await setMatch('Sent')
  const form = new FormData()
  form.append('cv', new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }), 'cv.pdf')
  const response = await fetch(`${baseUrl}/api/trainees/${traineeId}/cv`, {
    method: 'POST',
    body: form,
    headers: { 'X-Dev-User-Id': String(OFFICER) },
  })
  assert.equal(response.status, 403)
})

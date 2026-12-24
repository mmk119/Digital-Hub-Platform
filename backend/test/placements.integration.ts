import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import type {
  MatchedTrainee,
  NotMatchedTrainee,
  PlacementRecord,
  WorkingTrainee,
} from '../src/modules/placements/placementRepository'
import type { PlacementOutcome } from '../src/modules/placements/placementSchema'
import { listen } from './helpers'

let baseUrl: string
let close: () => Promise<void>

const director = 1
const admin = 2
const lead = 3
const trainer = 4
const officer = 9
const trainee = 12

const prefix = `Placement Test ${randomUUID()}`

type TestFixture = {
  traineeId: number
  hiringRequestId: number
  matchId: number
  placementId: number
}

type PlacementGroup<T> = {
  count: number
  items: T[]
}

type PlacementOverview = {
  notMatched: PlacementGroup<NotMatchedTrainee>
  matched: PlacementGroup<MatchedTrainee>
  working: PlacementGroup<WorkingTrainee>
}

let fixture: TestFixture | undefined

before(async () => {
  const server = await listen(app)

  baseUrl = server.baseUrl + '/api'
  close = server.close
})

after(async () => {
  try {
    if (close) await close()

    if (fixture) {
      await pool.query('DELETE FROM Placements WHERE PlacementID = $1', [fixture.placementId])

      await pool.query('DELETE FROM Matches WHERE MatchID = $1', [fixture.matchId])

      await pool.query('DELETE FROM HiringRequests WHERE HiringRequestID = $1', [
        fixture.hiringRequestId,
      ])

      await pool.query('DELETE FROM Users WHERE UserID = $1', [fixture.traineeId])
    }
  } finally {
    await pool.end()
  }
})

// Create isolated records instead of modifying seed placements.
async function createFixture(): Promise<TestFixture> {
  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    const userResult = await client.query<{ id: number }>(
      `
      INSERT INTO Users (
        FullName,
        Email,
        PasswordHash,
        Role
      )
      VALUES ($1, $2, $3, 'Trainee')
      RETURNING UserID AS id
      `,
      [prefix, `${randomUUID()}@example.test`, 'unused-test-password-hash'],
    )

    const traineeId = userResult.rows[0].id

    const requestResult = await client.query<{ id: number }>(
      `
      INSERT INTO HiringRequests (
        CompanyID,
        RoleTitle,
        DevelopersNeeded,
        JdFilePath,
        JdText,
        Status,
        CreatedBy
      )
      VALUES (
        3, $1, 1, $2, $3, 'Closed', $4
      )
      RETURNING HiringRequestID AS id
      `,
      [prefix, 'jds/test-fixture.pdf', 'Temporary placement integration test.', officer],
    )

    const hiringRequestId = requestResult.rows[0].id

    const matchResult = await client.query<{ id: number }>(
      `
      INSERT INTO Matches (
        HiringRequestID,
        TraineeID,
        Source,
        AddedBy,
        Status,
        SentAt,
        AnsweredAt
      )
      VALUES (
        $1, $2, 'Lead', $3, 'Accepted',
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      )
      RETURNING MatchID AS id
      `,
      [hiringRequestId, traineeId, lead],
    )

    const matchId = matchResult.rows[0].id

    const placementResult = await client.query<{ id: number }>(
      `
      INSERT INTO Placements (
        MatchID,
        StartDate,
        EndDate,
        Outcome,
        UpdatedAt
      )
      VALUES (
        $1, '2026-06-15', NULL,
        'InInternship', '2000-01-01 00:00:00'
      )
      RETURNING PlacementID AS id
      `,
      [matchId],
    )

    const placementId = placementResult.rows[0].id

    await client.query('COMMIT')

    return {
      traineeId,
      hiringRequestId,
      matchId,
      placementId,
    }
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

async function getFixture(): Promise<TestFixture> {
  fixture ??= await createFixture()

  return fixture
}

// Send real requests to the Express application.
function request(url: string, user?: number, options: RequestInit = {}) {
  return fetch(baseUrl + url, {
    ...options,
    headers: {
      ...(user === undefined ? {} : { 'X-Dev-User-Id': String(user) }),
      ...options.headers,
    },
  })
}

async function expectStatus(response: Response, status: number) {
  const body = await response.text()

  assert.equal(response.status, status, body)
}

async function getOverview(query = '', user = officer): Promise<PlacementOverview> {
  const response = await request(`/placements/overview${query}`, user)

  const body = await response.json()

  assert.equal(response.status, 200, JSON.stringify(body))

  return body.data
}

function updateOutcome(id: number | string, body: unknown, user = officer) {
  return request(`/placements/${id}`, user, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
}

async function savedPlacement(id: number): Promise<PlacementRecord> {
  const result = await pool.query<PlacementRecord>(
    `
    SELECT
      PlacementID AS "placementId",
      MatchID AS "matchId",
      StartDate::text AS "startDate",
      EndDate::text AS "endDate",
      Outcome AS "outcome",
      UpdatedAt::text AS "updatedAt"
    FROM Placements
    WHERE PlacementID = $1
    `,
    [id],
  )

  assert.ok(result.rows[0])

  return result.rows[0]
}

function allItems(overview: PlacementOverview) {
  return [...overview.notMatched.items, ...overview.matched.items, ...overview.working.items]
}

function assertCounts(overview: PlacementOverview) {
  assert.equal(overview.notMatched.count, overview.notMatched.items.length)

  assert.equal(overview.matched.count, overview.matched.items.length)

  assert.equal(overview.working.count, overview.working.items.length)
}

// Authentication and authorization.

test('Placement endpoints require authentication', async () => {
  await expectStatus(await request('/placements/overview'), 401)

  await expectStatus(
    await request('/placements/1', undefined, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ outcome: 'Kept' }),
    }),
    401,
  )
})

test('Director and employment officer can read the placement overview', async () => {
  for (const user of [director, officer]) {
    const overview = await getOverview('', user)

    assertCounts(overview)
  }
})

test('Other roles cannot read the placement overview', async () => {
  for (const user of [admin, lead, trainer, trainee]) {
    await expectStatus(await request('/placements/overview', user), 403)
  }
})

test('Other roles cannot update placement outcomes', async () => {
  const { placementId } = await getFixture()
  const beforeUpdate = await savedPlacement(placementId)

  for (const user of [admin, lead, trainer, trainee]) {
    await expectStatus(await updateOutcome(placementId, { outcome: 'Kept' }, user), 403)
  }

  assert.deepEqual(await savedPlacement(placementId), beforeUpdate)
})

// Placement overview categories.

test('Returns all three placement groups with correct counts', async () => {
  const overview = await getOverview()

  assert.ok(Array.isArray(overview.notMatched.items))
  assert.ok(Array.isArray(overview.matched.items))
  assert.ok(Array.isArray(overview.working.items))

  assertCounts(overview)

  assert.ok(overview.notMatched.count > 0)
  assert.ok(overview.matched.count > 0)
  assert.ok(overview.working.count > 0)
})

test('Not matched includes trainees with no matches', async () => {
  const overview = await getOverview()

  const row = overview.notMatched.items.find((item) => item.traineeId === 11)

  assert.ok(row)
  assert.equal(row.cohortId, 4)
  assert.equal(row.enrollmentStatus, 'InTraining')
})

test('Not matched includes Suggested, Removed and NotAccepted trainees', async () => {
  const overview = await getOverview()

  const ids = overview.notMatched.items.map((item) => item.traineeId)

  // Mahmoud: Suggested.
  // Nader: Removed.
  // Samer: NotAccepted.
  for (const id of [32, 48, 34]) {
    assert.ok(ids.includes(id))
  }
})

test('Not matched excludes dropped trainees, sent matches and placements', async () => {
  const overview = await getOverview()

  const ids = overview.notMatched.items.map((item) => item.traineeId)

  for (const id of [43, 29, 31, 35, 36, 30, 37, 39, 44, 45]) {
    assert.ok(!ids.includes(id))
  }
})

test('Not matched uses the latest enrollment without duplicate trainees', async () => {
  const overview = await getOverview()

  const rows = overview.notMatched.items.filter((item) => item.traineeId === 10)

  assert.equal(rows.length, 1)
  assert.equal(rows[0].cohortId, 4)
  assert.equal(rows[0].enrollmentStatus, 'InTraining')
})

test('Matched includes unanswered Sent matches with company details', async () => {
  const overview = await getOverview()

  for (const id of [29, 31, 35, 36]) {
    const row = overview.matched.items.find((item) => item.traineeId === id)

    assert.ok(row)
    assert.equal(row.companyId, 2)
    assert.equal(row.companyName, 'Tyre Tech Labs')
    assert.equal(row.hiringRequestId, 4)
    assert.equal(row.roleTitle, 'Junior React developer')
    assert.ok(row.sentAt)
  }
})

test('Matched excludes Suggested, Removed and answered matches', async () => {
  const overview = await getOverview()

  const ids = overview.matched.items.map((item) => item.matchId)

  for (const id of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 16, 17, 18]) {
    assert.ok(!ids.includes(id))
  }
})

test('Working includes only active placements with correct outcomes', async () => {
  const overview = await getOverview()

  const expected: {
    traineeId: number
    outcome: PlacementOutcome
  }[] = [
    { traineeId: 44, outcome: 'Kept' },
    { traineeId: 37, outcome: 'Kept' },
    { traineeId: 30, outcome: 'InInternship' },
  ]

  for (const item of expected) {
    const row = overview.working.items.find((placement) => placement.traineeId === item.traineeId)

    assert.ok(row)
    assert.equal(row.outcome, item.outcome)
    assert.ok(row.placementId > 0)
    assert.ok(row.companyName)
    assert.ok(row.startDate)
  }

  assert.ok(overview.working.items.every((row) => ['InInternship', 'Kept'].includes(row.outcome)))

  for (const traineeId of [45, 39]) {
    assert.equal(
      overview.working.items.some((row) => row.traineeId === traineeId),
      false,
    )
    assert.equal(
      overview.notMatched.items.some((row) => row.traineeId === traineeId),
      false,
    )
  }
})

test('Working joins placement, match, hiring request and company correctly', async () => {
  const overview = await getOverview()

  const karim = overview.working.items.find((item) => item.traineeId === 37)

  assert.ok(karim)
  assert.equal(karim.traineeName, 'Karim Aoun')
  assert.equal(karim.companyId, 3)
  assert.equal(karim.companyName, 'Phoenician Pay')
  assert.equal(karim.hiringRequestId, 2)
  assert.equal(karim.cohortId, 2)
  assert.equal(karim.startDate, '2026-06-15')
})

test('Returns one cohort track for each trainee card', async () => {
  const overview = await getOverview()

  const rows = allItems(overview).filter((item) => item.cohortId !== null)

  assert.ok(rows.length > 0)

  for (const row of rows) {
    assert.equal(row.trackId, 1)
    assert.equal(row.trackName, 'Full stack')
    assert.equal('tracks' in row, false)
  }
})
// Cohort and track filters.

test('Filters placement groups by cohort', async () => {
  const overview = await getOverview('?cohortId=3')

  assertCounts(overview)

  assert.ok(overview.notMatched.count >= 4)
  assert.ok(overview.matched.count >= 4)
  assert.ok(overview.working.count >= 1)

  for (const row of allItems(overview)) {
    assert.equal(row.cohortId, 3)
  }
})

test('Filters placement groups by cohort track', async () => {
  const overview = await getOverview('?trackId=1')

  assertCounts(overview)
  assert.ok(allItems(overview).length > 0)

  for (const row of allItems(overview)) {
    assert.equal(row.trackId, 1)
    assert.equal(row.trackName, 'Full stack')
  }
})

test('Combines cohort and track filters', async () => {
  const overview = await getOverview('?cohortId=3&trackId=1')

  assertCounts(overview)
  assert.ok(allItems(overview).length > 0)

  for (const row of allItems(overview)) {
    assert.equal(row.cohortId, 3)
    assert.equal(row.trackId, 1)
    assert.equal(row.trackName, 'Full stack')
  }
})

test('Returns empty groups when filters have no results', async () => {
  for (const query of ['?cohortId=2147483647', '?trackId=2147483647', '?cohortId=1&trackId=2']) {
    const overview = await getOverview(query)

    assert.deepEqual(overview, {
      notMatched: { count: 0, items: [] },
      matched: { count: 0, items: [] },
      working: { count: 0, items: [] },
    })
  }
})

test('Rejects invalid placement overview filters', async () => {
  for (const query of [
    'cohortId=abc',
    'cohortId=0',
    'trackId=-1',
    'trackId=1.5',
    'cohortId=2147483648',
    'cohortId=1&cohortId=2',
    'status=Kept',
  ]) {
    await expectStatus(await request(`/placements/overview?${query}`, officer), 400)
  }
})

// Updating placement outcomes.

test('Employment officer can update a placement to Kept', async () => {
  const { placementId } = await getFixture()

  const previous = await savedPlacement(placementId)

  const response = await updateOutcome(placementId, {
    outcome: 'Kept',
    endDate: '2026-12-20',
  })

  const body = await response.json()

  assert.equal(response.status, 200, JSON.stringify(body))
  assert.equal(body.data.placementId, placementId)
  assert.equal(body.data.outcome, 'Kept')
  assert.equal(body.data.endDate, '2026-12-20')

  const saved = await savedPlacement(placementId)

  assert.equal(saved.outcome, 'Kept')
  assert.equal(saved.endDate, '2026-12-20')
  assert.equal(saved.startDate, previous.startDate)
  assert.equal(saved.matchId, previous.matchId)
  assert.notEqual(saved.updatedAt, previous.updatedAt)

  const overview = await getOverview()

  const card = overview.working.items.find((item) => item.placementId === placementId)

  assert.ok(card)
  assert.equal(card.outcome, 'Kept')
  assert.equal(card.endDate, '2026-12-20')
})

test('Director can update a placement to Left', async () => {
  const { placementId, traineeId } = await getFixture()

  await expectStatus(
    await updateOutcome(
      placementId,
      {
        outcome: 'Left',
        endDate: '2026-12-20',
      },
      director,
    ),
    200,
  )

  const saved = await savedPlacement(placementId)

  assert.equal(saved.outcome, 'Left')
  assert.equal(saved.endDate, '2026-12-20')

  const overview = await getOverview()
  assert.equal(
    overview.working.items.some((row) => row.placementId === placementId),
    false,
  )
  assert.equal(
    overview.notMatched.items.some((row) => row.traineeId === traineeId),
    false,
  )
})

test('Updates a placement to NotKept', async () => {
  const { placementId, traineeId } = await getFixture()

  await expectStatus(
    await updateOutcome(placementId, {
      outcome: 'NotKept',
      endDate: '2026-12-20',
    }),
    200,
  )

  assert.equal((await savedPlacement(placementId)).outcome, 'NotKept')

  const overview = await getOverview()
  assert.equal(
    overview.working.items.some((row) => row.placementId === placementId),
    false,
  )
  assert.equal(
    overview.notMatched.items.some((row) => row.traineeId === traineeId),
    false,
  )
})

test('Updates a placement to InInternship and clears the end date', async () => {
  const { placementId } = await getFixture()

  await expectStatus(
    await updateOutcome(placementId, {
      outcome: 'InInternship',
      endDate: null,
    }),
    200,
  )

  const saved = await savedPlacement(placementId)

  assert.equal(saved.outcome, 'InInternship')
  assert.equal(saved.endDate, null)
})

test('Accepts an end date equal to the start date', async () => {
  const { placementId } = await getFixture()

  await expectStatus(
    await updateOutcome(placementId, {
      outcome: 'Left',
      endDate: '2026-06-15',
    }),
    200,
  )

  assert.equal((await savedPlacement(placementId)).endDate, '2026-06-15')
})

test('Allows Kept without an end date', async () => {
  const { placementId } = await getFixture()

  await expectStatus(
    await updateOutcome(placementId, {
      outcome: 'Kept',
    }),
    200,
  )

  const saved = await savedPlacement(placementId)

  assert.equal(saved.outcome, 'Kept')
  assert.equal(saved.endDate, null)
})

// Invalid updates must leave the stored placement unchanged.

test('Rejects Left and NotKept without an end date', async () => {
  const { placementId } = await getFixture()
  const previous = await savedPlacement(placementId)

  for (const outcome of ['Left', 'NotKept']) {
    await expectStatus(await updateOutcome(placementId, { outcome }), 400)

    await expectStatus(
      await updateOutcome(placementId, {
        outcome,
        endDate: null,
      }),
      400,
    )
  }

  assert.deepEqual(await savedPlacement(placementId), previous)
})

test('Rejects an end date before the start date', async () => {
  const { placementId } = await getFixture()
  const previous = await savedPlacement(placementId)

  const response = await updateOutcome(placementId, {
    outcome: 'Left',
    endDate: '2026-06-14',
  })

  const body = await response.json()

  assert.equal(response.status, 400)

  assert.ok(body.details.some((detail: { field: string }) => detail.field === 'endDate'))

  assert.deepEqual(await savedPlacement(placementId), previous)
})

test('Rejects invalid outcome bodies without modifying the placement', async () => {
  const { placementId } = await getFixture()
  const previous = await savedPlacement(placementId)

  for (const body of [
    {},
    { outcome: 'Pending' },
    { outcome: 'kept' },
    {
      outcome: 'Kept',
      endDate: '2026-02-30',
    },
    {
      outcome: 'Kept',
      startDate: '2025-01-01',
    },
    {
      outcome: 'Kept',
      matchId: 1,
    },
  ]) {
    await expectStatus(await updateOutcome(placementId, body), 400)
  }

  assert.deepEqual(await savedPlacement(placementId), previous)
})

test('Returns 404 for a nonexistent placement', async () => {
  await expectStatus(
    await updateOutcome(2147483647, {
      outcome: 'Kept',
    }),
    404,
  )
})

test('Rejects invalid placement IDs', async () => {
  for (const id of ['abc', '0', '-1', '2147483648']) {
    await expectStatus(
      await updateOutcome(id, {
        outcome: 'Kept',
      }),
      400,
    )
  }
})

test('Does not treat taught subjects as the cohort track', async () => {
  for (const trackId of [2, 3, 4]) {
    const overview = await getOverview(`?trackId=${trackId}`)

    assert.deepEqual(overview, {
      notMatched: { count: 0, items: [] },
      matched: { count: 0, items: [] },
      working: { count: 0, items: [] },
    })
  }
})

test('Preserves placements without a cohort or track', async () => {
  const { placementId } = await getFixture()

  const overview = await getOverview()

  const row = overview.working.items.find((item) => item.placementId === placementId)

  assert.ok(row)
  assert.equal(row.cohortId, null)
  assert.equal(row.trackId, null)
  assert.equal(row.trackName, null)
})

test('Rejects a second active placement for the same trainee', async () => {
  const { traineeId, placementId } = await getFixture()

  await expectStatus(
    await updateOutcome(placementId, {
      outcome: 'InInternship',
      endDate: null,
    }),
    200,
  )

  const result = await pool.query<{ id: number }>(
    `
    INSERT INTO HiringRequests (
      CompanyID, RoleTitle, DevelopersNeeded,
      JdFilePath, Status, CreatedBy
    )
    VALUES (3, $1, 1, $2, 'Closed', $3)
    RETURNING HiringRequestID AS id
    `,
    [`${prefix} second request`, 'jds/test-fixture.pdf', officer],
  )

  const requestId = result.rows[0].id

  try {
    const match = await pool.query<{ id: number }>(
      `
      INSERT INTO Matches (
        HiringRequestID, TraineeID, Source,
        AddedBy, Status, SentAt, AnsweredAt
      )
      VALUES (
        $1, $2, 'Lead', $3, 'Accepted',
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
      )
      RETURNING MatchID AS id
      `,
      [requestId, traineeId, lead],
    )

    const placement = await pool.query<{ id: number }>(
      `
      INSERT INTO Placements (
        MatchID, StartDate, EndDate, Outcome
      )
      VALUES ($1, '2026-06-15', '2026-12-20', 'Left')
      RETURNING PlacementID AS id
      `,
      [match.rows[0].id],
    )

    const secondId = placement.rows[0].id
    const previous = await savedPlacement(secondId)

    for (const outcome of ['InInternship', 'Kept']) {
      await expectStatus(await updateOutcome(secondId, { outcome }), 409)
    }

    assert.deepEqual(await savedPlacement(secondId), previous)
  } finally {
    await pool.query(
      `
      DELETE FROM Placements
      WHERE MatchID IN (
        SELECT MatchID FROM Matches
        WHERE HiringRequestID = $1
      )
      `,
      [requestId],
    )

    await pool.query('DELETE FROM Matches WHERE HiringRequestID = $1', [requestId])

    await pool.query('DELETE FROM HiringRequests WHERE HiringRequestID = $1', [requestId])
  }
})

test('Returns placements for a Mobile development cohort', async () => {
  const { traineeId, placementId } = await getFixture()

  const result = await pool.query<{ id: number }>(
    `
  INSERT INTO Cohorts (
    CohortNumber,
    TrackID,
    StartDate,
    EndDate,
    Status
  )
  VALUES (
    $1, 2, '2026-05-18', '2026-06-12', 'Closed'
  )
  RETURNING CohortID AS id
  `,
    [1000000 + traineeId],
  )

  const cohortId = result.rows[0].id

  try {
    await pool.query(
      `
    INSERT INTO Enrollments (
      TraineeID,
      CohortID,
      Status,
      JoinedAt
    )
    VALUES (
      $1, $2, 'Graduated', '2026-05-18'
    )
    `,
      [traineeId, cohortId],
    )

    const overview = await getOverview('?trackId=2')

    const row = overview.working.items.find((item) => item.placementId === placementId)

    assert.ok(row)
    assert.equal(row.cohortId, cohortId)
    assert.equal(row.trackId, 2)
    assert.equal(row.trackName, 'Mobile development')

    const combined = await getOverview(`?cohortId=${cohortId}&trackId=2`)

    assert.equal(combined.working.count, 1)
    assert.equal(combined.working.items[0].placementId, placementId)

    const wrongTrack = await getOverview(`?cohortId=${cohortId}&trackId=1`)

    assert.equal(wrongTrack.working.count, 0)
  } finally {
    await pool.query('DELETE FROM Enrollments WHERE TraineeID = $1 AND CohortID = $2', [
      traineeId,
      cohortId,
    ])

    await pool.query('DELETE FROM Cohorts WHERE CohortID = $1', [cohortId])
  }
})

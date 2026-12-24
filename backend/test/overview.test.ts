// Overview service and route, without a database: how the parts become the JSON, who reads the
// hiring and placement parts, and who gets in.
import assert from 'node:assert/strict'
import { after, before, mock, test } from 'node:test'
import type { PoolClient } from 'pg'
import { app } from '../src/app'
import { createAccessToken } from '../src/modules/auth/authTokens'
import { overviewRepository } from '../src/modules/overview/overviewRepository'
import {
  buildOverview,
  readParts,
  type OverviewParts,
} from '../src/modules/overview/overviewService'
import { listen } from './helpers'

const day = (date: string, presentOrLate: number | null, total: number | null) => ({
  date,
  presentOrLate,
  total,
})
const week = [
  day('2026-12-21', 17, 18),
  day('2026-12-22', 17, 18),
  day('2026-12-23', null, null),
  day('2026-12-24', null, null),
  day('2026-12-25', null, null),
]

const parts: OverviewParts = {
  training: [
    { cohortId: 4, cohortNumber: 4, trackName: 'Full stack', traineeCount: 18, week },
    { cohortId: 6, cohortNumber: 6, trackName: 'Mobile development', traineeCount: 12, week },
  ],
  today: null,
  cohorts: [],
  lowAttendance: {
    minRate: 80,
    total: 1,
    items: [{ traineeId: 24, fullName: 'Bilal Odeh', cohortId: 4, cohortNumber: 4, rate: 40 }],
  },
  absenceRequests: { total: 0, items: [] },
  hiring: {
    open: 3,
    waitingForMatching: {
      total: 1,
      items: [
        {
          hiringRequestId: 5,
          companyName: 'NextStep EdTech',
          roleTitle: 'Full stack trainee developer',
          developersNeeded: 2,
          status: 'Matching',
        },
      ],
    },
  },
  placements: {
    thisYear: { total: 5, kept: 2, inInternship: 1, notKept: 1, left: 1 },
    recent: [],
  },
}

test('The trainees in training add up over every cohort in training, each with its week', () => {
  const overview = buildOverview(parts)
  assert.deepEqual(overview.traineesInTraining, {
    total: 30,
    cohorts: [
      { cohortId: 4, cohortNumber: 4, trackName: 'Full stack' },
      { cohortId: 6, cohortNumber: 6, trackName: 'Mobile development' },
    ],
  })
  assert.deepEqual(overview.week, [
    { cohortId: 4, cohortNumber: 4, traineeCount: 18, days: week },
    { cohortId: 6, cohortNumber: 6, traineeCount: 12, days: week },
  ])
})

test('The director gets the hiring and placement parts, and the minimum sits with the low list', () => {
  const overview = buildOverview(parts)
  assert.deepEqual(overview.openHiringRequests, { total: 3, waitingForMatching: 1 })
  assert.deepEqual(overview.placedThisYear, parts.placements?.thisYear)
  assert.deepEqual(overview.needsAttention, {
    minRate: 80,
    lowAttendance: { total: 1, items: parts.lowAttendance.items },
    absenceRequests: { total: 0, items: [] },
    waitingForMatching: parts.hiring?.waitingForMatching,
  })
  assert.deepEqual(overview.recentPlacements, [])
})

test('Without the hiring and placement parts (the admin), those keys are null', () => {
  const overview = buildOverview({ ...parts, hiring: null, placements: null })
  assert.equal(overview.openHiringRequests, null)
  assert.equal(overview.placedThisYear, null)
  assert.equal(overview.needsAttention.waitingForMatching, null)
  assert.equal(overview.recentPlacements, null)
  assert.equal(overview.traineesInTraining.total, 30)
})

test('Only the director reads hiring and placements, and every part uses the same client', async (t) => {
  const db = {} as PoolClient
  const used = new Set<unknown>()
  const calls: string[] = []
  const stub = <K extends keyof typeof overviewRepository>(name: K, value: unknown) =>
    t.mock.method(overviewRepository, name, async (client: unknown) => {
      used.add(client)
      calls.push(name)
      return value
    })
  stub('findTrainingCohorts', parts.training)
  stub('findToday', parts.today)
  stub('findCohorts', parts.cohorts)
  stub('findLowAttendance', parts.lowAttendance)
  stub('findPendingAbsenceRequests', parts.absenceRequests)
  stub('findHiringRequests', parts.hiring)
  stub('findPlacements', parts.placements)

  assert.deepEqual(await readParts('Admin', db), { ...parts, hiring: null, placements: null })
  assert.ok(!calls.includes('findHiringRequests') && !calls.includes('findPlacements'))

  calls.length = 0
  assert.deepEqual(await readParts('Director', db), parts)
  assert.ok(calls.includes('findHiringRequests') && calls.includes('findPlacements'))
  assert.deepEqual([...used], [db])
})

let baseUrl: string
let close: () => Promise<void>

before(async () => {
  ;({ baseUrl, close } = await listen(app))
})

after(async () => {
  mock.restoreAll()
  await close()
})

test('GET /api/overview: 401 without signing in, 403 for a trainer, the officer and a trainee', async () => {
  assert.equal((await fetch(`${baseUrl}/api/overview`)).status, 401)
  for (const [id, role] of [
    [3, 'Trainer'],
    [9, 'EmploymentOfficer'],
    [12, 'Trainee'],
  ] as const) {
    const response = await fetch(`${baseUrl}/api/overview`, {
      headers: { Cookie: `accessToken=${createAccessToken(id, role)}` },
    })
    assert.equal(response.status, 403, role)
    assert.deepEqual(await response.json(), { error: "You don't have access to this." })
  }
})

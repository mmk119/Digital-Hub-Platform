import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { env } from '../src/config/env'
import { checkAnswer, matchingAi, outputText } from '../src/modules/matching/matchingAi'
import {
  anonymize,
  compareCandidates,
  compareRows,
  passesFilters,
  sameIds,
  MAX_CANDIDATES,
  pickCandidates,
  rulesScore,
  skillsInJd,
  toAnonymousProfiles,
  topSuggestions,
  type Candidate,
  type RankedRow,
} from '../src/modules/matching/matchingRules'
import { joinNames } from '../src/modules/matching/matchingService'
import {
  addableQuerySchema,
  addMatchSchema,
  matchStatusSchema,
  sendListSchema,
} from '../src/modules/matching/matchingSchema'

const realFetch = globalThis.fetch
const realKey = env.openai.apiKey

afterEach(() => {
  globalThis.fetch = realFetch
  env.openai.apiKey = realKey
})

function candidate(traineeId: number, changes: Partial<Candidate> = {}): Candidate {
  return {
    traineeId,
    fullName: 'Rana Khalil',
    email: 'rana.khalil@digitalhub.test',
    phone: '+961 3 123 456',
    skills: 'React, Node.js',
    bio: 'Rana Khalil builds web apps.',
    cvText: 'Rana Khalil. Junior developer.',
    trackName: 'Full stack',
    enrollmentStatus: 'InTraining',
    group: 'A',
    waitingFor: null,
    attendanceRate: 90,
    averageGrade: 80,
    ...changes,
  }
}

function row(changes: Partial<RankedRow>): RankedRow {
  return {
    source: 'AI',
    status: 'Suggested',
    group: 'A',
    aiScore: 80,
    attendanceRate: 90,
    averageGrade: 80,
    createdAt: '2026-12-21 10:00:00',
    ...changes,
  }
}

test('anonymize removes the name, email, phone and links, and keeps years', () => {
  const cv =
    'Rana Khalil. Email rana.khalil@gmail.com, phone +961 3 123 456 or 03-123456. ' +
    'GitHub: github.com/ranakhalil and https://ranak.dev. Khalil worked at X from 2023-2024.'

  const clean = anonymize(cv, 'Rana Khalil')

  assert.doesNotMatch(clean, /rana|khalil/i)
  assert.doesNotMatch(clean, /@|123 456|123456|github\.com|ranak\.dev/)
  assert.match(clean, /\[name\]\. Email \[email\], phone \[phone\] or \[phone\]/)
  assert.match(clean, /from 2023-2024/)
  assert.equal(anonymize(null, 'Rana Khalil'), '')
})

test('skillsInJd matches whole skills only: Node.js yes, Java not inside JavaScript', () => {
  const jd = 'Junior developer. JavaScript, Node.js, React and PostgreSQL.'

  assert.deepEqual(skillsInJd('Java, Node.js, React, Python', jd), ['Node.js', 'React'])
  assert.deepEqual(skillsInJd(null, jd), [])
})

test('pickCandidates puts never sent first, then JD skills, attendance and grades, at most 20', () => {
  const jd = 'React and Node.js'
  const picked = pickCandidates(
    [
      candidate(1, { group: 'C', skills: 'React, Node.js' }),
      candidate(2, { group: 'B', skills: 'React, Node.js' }),
      candidate(3, { group: 'A', skills: 'React' }),
      candidate(4, { group: 'A', skills: 'React, Node.js', attendanceRate: 70 }),
      candidate(5, { group: 'A', skills: 'React, Node.js', attendanceRate: 95 }),
    ],
    jd,
  )

  assert.deepEqual(
    picked.map((item) => item.traineeId),
    [5, 4, 3, 2, 1],
  )

  const many = Array.from({ length: 30 }, (_, index) => candidate(index + 1))
  assert.equal(pickCandidates(many, jd).length, MAX_CANDIDATES)
})

test('The AI gets T numbers and no name, email, phone or database id', () => {
  const { profiles, idMap } = toAnonymousProfiles([candidate(17), candidate(42)])
  const sent = JSON.stringify(profiles)

  assert.deepEqual(
    profiles.map((profile) => profile.id),
    ['T1', 'T2'],
  )
  assert.equal(idMap.get('T2'), 42)
  assert.doesNotMatch(sent, /Rana|Khalil|digitalhub\.test|123 456|traineeId|"17"|"42"/)
  assert.deepEqual(profiles[0].skills, ['React', 'Node.js'])
})

test('The rules score is 40 plus 15 per JD skill, at most 100, with a plain reason', () => {
  const jd = 'React, Node.js, PostgreSQL, Docker and AWS'

  assert.deepEqual(rulesScore(candidate(1, { skills: 'React' }), jd), {
    traineeId: 1,
    score: 55,
    reason: 'Rules only: React is in the JD.',
  })
  assert.equal(
    rulesScore(candidate(1, { skills: 'React, Node.js' }), jd).reason,
    'Rules only: React and Node.js are in the JD.',
  )
  assert.equal(
    rulesScore(candidate(1, { skills: 'React, Node.js, PostgreSQL, Docker, AWS' }), jd).score,
    100,
  )
  assert.equal(rulesScore(candidate(1, { skills: 'Python' }), jd).score, 40)
})

test('The final order: strong never sent, strong sent before, weak fits, waiting, lead added, removed', () => {
  const rows = {
    removed: row({ status: 'Removed', aiScore: 99 }),
    lead: row({ source: 'Lead', aiScore: null }),
    waiting: row({ group: 'C', aiScore: 95 }),
    weak: row({ group: 'A', aiScore: 50 }),
    sentBefore: row({ group: 'B', aiScore: 90 }),
    strongLowAttendance: row({ group: 'A', aiScore: 95, attendanceRate: 60 }),
    strong: row({ group: 'A', aiScore: 70 }),
  }

  const order = Object.entries(rows)
    .sort(([, a], [, b]) => compareRows(a, b))
    .map(([name]) => name)

  assert.deepEqual(order, [
    'strong',
    'strongLowAttendance',
    'sentBefore',
    'weak',
    'waiting',
    'lead',
    'removed',
  ])
})

test('checkAnswer accepts each T number once with a 0 to 100 score, and refuses anything else', () => {
  const good = {
    matches: [
      { id: 'T1', score: 90, reason: 'React and Node.js fit.' },
      { id: 'T2', score: 0, reason: 'No skills fit.' },
    ],
  }

  assert.equal(checkAnswer(good, ['T1', 'T2']).length, 2)
  assert.throws(() => checkAnswer(good, ['T1', 'T2', 'T3']))
  assert.throws(() => checkAnswer({ matches: [good.matches[0], good.matches[0]] }, ['T1', 'T2']))
  assert.throws(() => checkAnswer({ matches: [{ ...good.matches[0], id: 'T9' }] }, ['T1']))
  assert.throws(() => checkAnswer({ matches: [{ ...good.matches[0], score: 101 }] }, ['T1']))
  assert.throws(() => checkAnswer({ matches: [{ ...good.matches[0], score: 7.5 }] }, ['T1']))
  assert.throws(() => checkAnswer({ matches: [{ ...good.matches[0], reason: ' ' }] }, ['T1']))
  assert.throws(() => checkAnswer('not json', ['T1']))
})

test('outputText reads the message text of a Responses API answer', () => {
  assert.equal(
    outputText({
      output: [
        { type: 'reasoning', content: [] },
        { type: 'message', content: [{ type: 'output_text', text: '{"matches":[]}' }] },
      ],
    }),
    '{"matches":[]}',
  )
  assert.throws(() => outputText({ output: [] }))
})

test('scoreProfiles sends JSON schema output and anonymous profiles, and reads the scores', async () => {
  env.openai.apiKey = 'test-key'
  let sentBody: Record<string, any> = {}
  let sentHeaders: Record<string, string> = {}

  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    sentBody = JSON.parse(String(init.body))
    sentHeaders = init.headers as Record<string, string>
    const text = JSON.stringify({ matches: [{ id: 'T1', score: 88, reason: 'React fits.' }] })
    return new Response(
      JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text }] }] }),
      { status: 200 },
    )
  }) as typeof fetch

  const { profiles } = toAnonymousProfiles([candidate(7)])
  const scores = await matchingAi.scoreProfiles(
    { roleTitle: 'Frontend developer', companyField: 'Agency', jdText: 'React' },
    profiles,
  )

  assert.deepEqual(scores, [{ id: 'T1', score: 88, reason: 'React fits.' }])
  assert.equal(sentHeaders.Authorization, 'Bearer test-key')
  assert.equal(sentBody.model, env.openai.model)
  assert.equal(sentBody.text.format.type, 'json_schema')
  assert.equal(sentBody.text.format.strict, true)
  assert.equal(sentBody.store, false)
  assert.doesNotMatch(String(sentBody.input), /Rana|Khalil|digitalhub\.test/)
})

test('scoreProfiles fails without a key, on an error answer and on broken JSON', async () => {
  const { profiles } = toAnonymousProfiles([candidate(7)])
  const job = { roleTitle: 'Frontend developer', companyField: null, jdText: 'React' }

  env.openai.apiKey = ''
  await assert.rejects(matchingAi.scoreProfiles(job, profiles), /OPENAI_API_KEY is not set/)

  env.openai.apiKey = 'test-key'
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: { message: 'Incorrect API key' } }), {
      status: 401,
    })) as typeof fetch
  await assert.rejects(matchingAi.scoreProfiles(job, profiles), /OpenAI answered 401/)

  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        output: [{ type: 'message', content: [{ type: 'output_text', text: '{"matches":' }] }],
      }),
      { status: 200 },
    )) as typeof fetch
  await assert.rejects(matchingAi.scoreProfiles(job, profiles))
})

test('topSuggestions keeps the best (needed + 2) in the order the lead sees', () => {
  const picked = [
    candidate(1, { group: 'A' }),
    candidate(2, { group: 'A', attendanceRate: 50 }),
    candidate(3, { group: 'B' }),
    candidate(4, { group: 'C', waitingFor: 'Tyre Tech Labs' }),
    candidate(5, { group: 'A' }),
  ]
  const scored = [
    { traineeId: 1, score: 70, reason: 'Fit.' },
    { traineeId: 2, score: 95, reason: 'Fit.' },
    { traineeId: 3, score: 99, reason: 'Fit.' },
    { traineeId: 4, score: 100, reason: 'Fit.' },
    { traineeId: 5, score: 40, reason: 'Weak.' },
  ]

  assert.deepEqual(
    topSuggestions(scored, picked, 1).map((item) => item.traineeId),
    [1, 2, 3],
  )
  assert.equal(topSuggestions(scored, picked, 10).length, 5)
})

test('compareCandidates ranks the add search like the AI picks: group, JD skills, attendance, grade', () => {
  const jd = 'React and Node.js developer'
  const facts = (traineeId: number, changes: Partial<Candidate> = {}) =>
    candidate(traineeId, changes)
  const rows = [
    facts(1, { group: 'B', skills: 'React, Node.js' }),
    facts(2, { group: 'A', skills: 'Python', attendanceRate: 99 }),
    facts(3, { group: 'A', skills: 'React', attendanceRate: 70 }),
    facts(4, { group: 'A', skills: 'React', attendanceRate: 90 }),
    facts(5, { group: 'C', skills: 'React, Node.js', attendanceRate: 100 }),
  ]

  const order = [...rows].sort((a, b) => compareCandidates(a, b, jd)).map((row) => row.traineeId)
  assert.deepEqual(order, [4, 3, 2, 1, 5])
})

test('The edit schemas: only Removed or Suggested, a whole trainee id, and a short search', () => {
  assert.equal(matchStatusSchema.safeParse({ status: 'Removed' }).success, true)
  assert.equal(matchStatusSchema.safeParse({ status: 'Suggested' }).success, true)
  for (const status of ['Sent', 'Accepted', 'removed', '', 1]) {
    assert.equal(matchStatusSchema.safeParse({ status }).success, false, String(status))
  }
  assert.equal(matchStatusSchema.safeParse({ status: 'Removed', reason: 'x' }).success, false)

  assert.equal(addMatchSchema.safeParse({ traineeId: 12 }).success, true)
  for (const traineeId of ['12', 0, -3, 1.5, 2147483648, null]) {
    const result = addMatchSchema.safeParse({ traineeId })
    assert.equal(result.success, false, String(traineeId))
    assert.equal(result.error?.issues[0].message, 'Choose a trainee to add.')
  }

  assert.deepEqual(addableQuerySchema.parse({ search: '  react  ' }), { search: 'react' })
  assert.deepEqual(addableQuerySchema.parse({}), {})
  assert.equal(addableQuerySchema.safeParse({ search: 'a'.repeat(101) }).success, false)
  assert.equal(addableQuerySchema.safeParse({ cohort: '4' }).success, false)
})

test('joinNames writes names the way a sentence does', () => {
  assert.equal(joinNames([]), '')
  assert.equal(joinNames(['Bilal Odeh']), 'Bilal Odeh')
  assert.equal(joinNames(['Bilal Odeh', 'Lina Haddad']), 'Bilal Odeh and Lina Haddad')
  assert.equal(joinNames(['A', 'B', 'C']), 'A, B and C')
})

test('sameIds: the same trainees in any order, nothing more or less', () => {
  assert.equal(sameIds([3, 1, 2], [1, 2, 3]), true)
  assert.equal(sameIds([1, 2], [1, 2, 3]), false)
  assert.equal(sameIds([1, 2, 3], [1, 2]), false)
  assert.equal(sameIds([1, 2], [1, 3]), false)
  assert.equal(sameIds([], []), true)
})

test('sendListSchema: at least one whole trainee id, each once, no upper limit, nothing else', () => {
  assert.deepEqual(sendListSchema.parse({ traineeIds: [16, 17] }), { traineeIds: [16, 17] })
  // The BRD sets no limit on matches per request
  const many = Array.from({ length: 150 }, (_, index) => index + 1)
  assert.equal(sendListSchema.safeParse({ traineeIds: many }).success, true)
  const refused = [
    {},
    { traineeIds: [] },
    { traineeIds: [16, 16] },
    { traineeIds: [-1] },
    { traineeIds: ['16'] },
    { traineeIds: [16], extra: true },
  ]
  for (const body of refused) {
    assert.equal(sendListSchema.safeParse(body).success, false, JSON.stringify(body).slice(0, 40))
  }
})

test('passesFilters: search, cohort, skill, attendance and never sent, as typed and any case', () => {
  const bilal = {
    fullName: 'Bilal Odeh',
    cohortId: 4,
    skills: 'React, Node.js',
    attendanceRate: 40,
    group: 'A' as const,
  }
  assert.equal(passesFilters(bilal, {}), true)
  assert.equal(passesFilters(bilal, { search: 'bil' }), true)
  assert.equal(passesFilters(bilal, { search: 'NODE' }), true)
  assert.equal(passesFilters(bilal, { search: 'python' }), false)
  assert.equal(passesFilters(bilal, { cohortId: 4 }), true)
  assert.equal(passesFilters(bilal, { cohortId: 3 }), false)
  assert.equal(passesFilters(bilal, { skill: 'react' }), true)
  assert.equal(passesFilters(bilal, { skill: 'odeh' }), false)
  assert.equal(passesFilters(bilal, { minAttendance: 40 }), true)
  assert.equal(passesFilters(bilal, { minAttendance: 80 }), false)
  assert.equal(passesFilters({ ...bilal, attendanceRate: null }, { minAttendance: 0 }), false)
  assert.equal(passesFilters(bilal, { neverSent: true }), true)
  assert.equal(passesFilters({ ...bilal, group: 'B' }, { neverSent: true }), false)
  assert.equal(passesFilters({ ...bilal, group: 'B' }, { neverSent: false }), true)
  assert.equal(passesFilters({ ...bilal, skills: null }, { skill: 'react' }), false)
  assert.equal(passesFilters(bilal, { search: '%' }), false)
})

test('addableQuerySchema: the panel filters as query strings', () => {
  assert.deepEqual(
    addableQuerySchema.parse({
      cohortId: '4',
      minAttendance: '80',
      neverSent: 'true',
      limit: '200',
    }),
    { cohortId: 4, minAttendance: 80, neverSent: 'true', limit: 200 },
  )
  // A minimum from Settings can have decimals
  assert.equal(addableQuerySchema.parse({ minAttendance: '80.5' }).minAttendance, 80.5)
  for (const query of [
    { cohortId: '0' },
    { cohortId: 'x' },
    { minAttendance: '101' },
    { minAttendance: '8.55555' },
    { minAttendance: '100.01' },
    { minAttendance: 'abc' },
    { neverSent: 'yes' },
    { limit: '201' },
    { limit: '0' },
    { skill: 'a'.repeat(51) },
    { cohortId: ['1', '2'] },
  ]) {
    assert.equal(addableQuerySchema.safeParse(query).success, false, JSON.stringify(query))
  }
})

// Fake answers for the AI matching module (SCRUM-34, 35 and 36), the same requests as
// mocks/hiringRequests.ts. Owner: Mohammad. Request 2 is Open with no list, 4 is Matching with a
// list, 3 was Sent. Trainees not on a list can be added from the pool.

import { delay, http, HttpResponse } from 'msw'
import type {
  AddableCohort,
  AddableTrainee,
  Match,
  MatchingList,
  MatchingRequest,
  MatchingRun,
  SentList,
  TraineeProfile,
} from '../pages/matching/matchingTypes'
import { mockMinRate } from './settings'

function request(
  hiringRequestId: number,
  companyName: string,
  roleTitle: string,
  developersNeeded: number,
  status: MatchingRequest['status'],
): MatchingRequest {
  return {
    hiringRequestId,
    companyName,
    companyField: 'Fintech',
    roleTitle,
    developersNeeded,
    deadline: '2027-01-20',
    status,
    jdText: `${roleTitle}. React, Node.js and PostgreSQL. Work with a senior developer.`,
    jdUrl: `/api/hiring-requests/${hiringRequestId}/jd`,
  }
}

function match(matchId: number, fullName: string, changes: Partial<Match> = {}): Match {
  return {
    matchId,
    traineeId: matchId + 100,
    fullName,
    cohortNumber: 4,
    trackName: 'Full stack',
    source: 'AI',
    status: 'Suggested',
    aiScore: 85,
    aiReason: 'React, Node.js and PostgreSQL fit the JD.',
    group: 'A',
    waitingFor: null,
    attendanceRate: 95,
    averageGrade: 84,
    sentAt: null,
    answeredAt: null,
    createdAt: '2026-12-21 10:00:00',
    skills: ['React', 'Node.js', 'PostgreSQL', 'Git', 'Tailwind'],
    jdSkills: ['React', 'Node.js', 'PostgreSQL'],
    ...changes,
  }
}

// The list a run gives: the order the real API works out
function ranked(): Match[] {
  return [
    match(21, 'Rana Khalil', { aiScore: 92 }),
    match(22, 'Maya Hamdan', { aiScore: 89 }),
    match(23, 'Bilal Odeh', { aiScore: 90, attendanceRate: 40 }),
    match(24, 'Samer Khoury', { aiScore: 88, group: 'B' }),
    match(25, 'Omar Saleh', {
      aiScore: 45,
      aiReason: 'Backend skills, little React.',
      skills: ['Python', 'Django', 'PostgreSQL', 'Docker', 'Linux', 'Redis', 'Celery', 'Nginx'],
      jdSkills: ['PostgreSQL'],
    }),
    match(26, 'Rasha Hijazi', { aiScore: 93, group: 'C', waitingFor: 'Tyre Tech Labs' }),
  ]
}

// The lists as stored; the minimum is added when one is answered, from the fake Settings
type StoredList = Omit<MatchingList, 'minRate'>

function current(list: StoredList): MatchingList {
  return { ...list, minRate: mockMinRate() }
}

function seed(): Map<number, StoredList> {
  return new Map([
    // Needs 4, so a run keeps all 6 of the ranked list (4 + 2)
    [
      2,
      {
        request: request(2, 'Phoenician Pay', 'Backend developer', 4, 'Open'),
        matches: [],
      },
    ],
    [
      3,
      {
        request: request(3, 'Tyre Tech Labs', 'Junior React developer', 3, 'Sent'),
        matches: [
          match(31, 'Aya Mustafa', { status: 'Sent', sentAt: '2026-12-13 12:00:00' }),
          // The company already said yes to Hadi
          match(32, 'Hadi Barakat', {
            source: 'Lead',
            aiScore: null,
            aiReason: null,
            status: 'Accepted',
            sentAt: '2026-12-13 12:00:00',
            answeredAt: '2026-12-15 10:00:00',
          }),
          // Taken off before sending: the company never saw this one
          match(33, 'Nour Awad', { status: 'Removed' }),
        ],
      },
    ],
    [
      4,
      {
        request: request(4, 'Phoenician Pay', 'Full stack developer', 2, 'Matching'),
        matches: [
          match(41, 'Mohammad Kassem', { aiScore: 87 }),
          match(42, 'Jeneen Abou Laila', { aiScore: 81 }),
          match(43, 'Lina Haddad', { source: 'Lead', aiScore: null, aiReason: null }),
        ],
      },
    ],
  ])
}

// The JD of every fake request names these three
const JD_SKILLS = ['React', 'Node.js', 'PostgreSQL']

function addable(
  traineeId: number,
  fullName: string,
  skills: string[],
  changes: Partial<AddableTrainee> = {},
): AddableTrainee {
  return {
    traineeId,
    fullName,
    cohortId: 4,
    cohortNumber: 4,
    trackName: 'Full stack',
    group: 'A',
    waitingFor: null,
    attendanceRate: 90,
    averageGrade: 82,
    skills,
    jdSkills: skills.filter((skill) => JD_SKILLS.includes(skill)),
    ...changes,
  }
}

// Everyone who can be matched: the trainees a run suggests, and a few more
function pool(): AddableTrainee[] {
  const fromRuns = ranked().map(({ matchId: _id, source: _s, status: _st, ...rest }) =>
    addable(rest.traineeId, rest.fullName, rest.skills, {
      group: rest.group,
      waitingFor: rest.waitingFor,
      attendanceRate: rest.attendanceRate,
      averageGrade: rest.averageGrade,
    }),
  )
  return [
    ...fromRuns,
    addable(201, 'Hiba Mansour', ['React', 'Node.js', 'TypeScript'], { attendanceRate: 92 }),
    addable(202, 'Karim Nassar', ['Python', 'Django', 'PostgreSQL'], { attendanceRate: 88 }),
    addable(203, 'Rami Daher', ['React', 'Figma'], { group: 'B', attendanceRate: 85 }),
    addable(204, 'Sara Itani', ['Node.js', 'Express', 'MongoDB'], { attendanceRate: 74 }),
    addable(205, 'Tala Fares', ['Java', 'Spring'], {
      group: 'C',
      waitingFor: 'Cedar Soft',
      cohortId: 3,
      cohortNumber: 3,
      attendanceRate: null,
    }),
  ]
}

const groupOrder = { A: 0, B: 1, C: 2 }

// Like the real ranking, simply: AI suggestions as ranked, then the lead's, then removed.
// Match ids follow the ranking, so a trainee put back goes back to their place.
function order(matches: Match[]): Match[] {
  const rank = (item: Match) => (item.status === 'Removed' ? 2 : item.source === 'Lead' ? 1 : 0)
  return [...matches].sort((a, b) => rank(a) - rank(b) || a.matchId - b.matchId)
}

let lists = seed()
let aiFails = false
let nextMatchId = 500

// Tests call this so every test starts from the same lists
export function resetMockMatching(): void {
  lists = seed()
  aiFails = false
  nextMatchId = 500
}

// The list was sent somewhere else meanwhile: the next change gets the real API's 409
export function sendMockList(requestId: number): void {
  const list = lists.get(requestId)
  if (list) {
    list.request = { ...list.request, status: 'Sent' }
    list.matches = list.matches.map((item) =>
      item.status === 'Suggested'
        ? { ...item, status: 'Sent', sentAt: '2026-12-22 10:00:00' }
        : item,
    )
  }
}

// Another lead removes everyone while this page is open (tests only)
export function removeAllElsewhere(requestId: number): void {
  const list = lists.get(requestId)
  if (list) {
    list.matches = order(
      list.matches.map((item) =>
        item.status === 'Suggested' ? { ...item, status: 'Removed' } : item,
      ),
    )
  }
}

// Another lead adds a trainee from the pool while this page is open (tests only)
export function addToMockListElsewhere(requestId: number, traineeId: number): void {
  const list = lists.get(requestId)
  const trainee = pool().find((item) => item.traineeId === traineeId)
  if (list && trainee) {
    nextMatchId += 1
    list.matches = order([
      ...list.matches,
      match(nextMatchId, trainee.fullName, {
        ...trainee,
        source: 'Lead',
        aiScore: null,
        aiReason: null,
        createdAt: '2026-12-22 10:00:00',
      }),
    ])
  }
}

function profileOf(
  requestId: number,
  traineeId: number,
  fullName: string,
  skills: string[],
): TraineeProfile {
  const email = `${fullName.toLowerCase().replace(/[^a-z]+/g, '.')}@digitalhub.test`
  // Rana has a PDF too, Maya never uploaded a CV, everyone else has the text read from theirs
  const noCv = fullName === 'Maya Hamdan'
  return {
    traineeId,
    fullName,
    email,
    phone: '+961 70 123 456',
    githubUrl: `https://github.com/${fullName.split(' ')[0].toLowerCase()}`,
    bio: `${fullName.split(' ')[0]} likes building full stack apps and working in a team.`,
    cvText: noCv
      ? null
      : `${fullName}\nFull stack trainee at The Digital Hub.\n\nSkills: ${skills.join(', ')}.\n\nProjects\nA booking app with React, Node.js and PostgreSQL: sign in, payments and an admin page.\nA weather dashboard that reads a public API.`,
    cvUrl:
      fullName === 'Rana Khalil'
        ? `/api/hiring-requests/${requestId}/trainees/${traineeId}/cv`
        : null,
    cohortNumber: 4,
    trackName: 'Full stack',
    skills,
    jdSkills: skills.filter((skill) => JD_SKILLS.includes(skill)),
  }
}

const editable = (list: StoredList) =>
  list.request.status === 'Open' || list.request.status === 'Matching'

const closedList = (list: StoredList) =>
  HttpResponse.json(
    {
      error:
        list.request.status === 'Sent'
          ? "This list was already sent, so it can't change."
          : `This request is ${list.request.status.toLowerCase()}, so its list can't change.`,
    },
    { status: 409 },
  )

// The next run answers like the real API when OpenAI fails
export function failNextMatchingRun(): void {
  aiFails = true
}

const notFound = () => HttpResponse.json({ error: 'Hiring request not found.' }, { status: 404 })

export const matchingHandlers = [
  http.get('*/api/hiring-requests/:id/matches', ({ params }) => {
    const list = lists.get(Number(params.id))
    return list ? HttpResponse.json({ data: current(list) }) : notFound()
  }),

  http.post('*/api/hiring-requests/:id/matching/run', async ({ params }) => {
    const list = lists.get(Number(params.id))
    if (!list) {
      return notFound()
    }

    if (list.request.status !== 'Open' && list.request.status !== 'Matching') {
      return HttpResponse.json(
        { error: 'AI matching only runs for an Open or Matching request.' },
        { status: 409 },
      )
    }

    // Long enough for the page to show it is working
    await delay(150)

    const usedAi = !aiFails
    aiFails = false
    const kept = list.matches.filter((item) => item.source === 'Lead' || item.status === 'Removed')
    // Like the real API: the AI scores them all, the best (needed + 2) are saved
    const scoredCount = ranked().length
    const fresh = ranked()
      .slice(0, list.request.developersNeeded + 2)
      .map((item) =>
        usedAi
          ? item
          : { ...item, aiReason: 'Rules only: React and Node.js are in the JD.', aiScore: 70 },
      )

    list.request = { ...list.request, status: 'Matching' }
    list.matches = [...fresh, ...kept]

    const answer: MatchingRun = {
      ...current(list),
      run: {
        usedAi,
        candidates: scoredCount,
        suggested: fresh.length,
        message: usedAi ? null : "The AI didn't answer, so this list uses the matching rules only.",
      },
    }
    return HttpResponse.json({ data: answer })
  }),

  // SCRUM-35 and 102: who can be added, best first, by name or skill and the panel's filters
  http.get('*/api/hiring-requests/:id/trainees', ({ params, request }) => {
    const list = lists.get(Number(params.id))
    if (!list) {
      return notFound()
    }
    const query = new URL(request.url).searchParams
    const text = (name: string) => (query.get(name) ?? '').trim().toLowerCase()
    const search = text('search')
    const skill = text('skill')
    const cohortId = Number(query.get('cohortId') ?? 0)
    const minAttendance = query.has('minAttendance') ? Number(query.get('minAttendance')) : null
    const neverSent = query.get('neverSent') === 'true'
    const limit = Number(query.get('limit') ?? 20)
    if (minAttendance !== null && (minAttendance < 0 || minAttendance > 100)) {
      return HttpResponse.json(
        {
          error: 'Some of the details are not right.',
          details: [{ field: 'minAttendance', message: 'Attendance is from 0 to 100.' }],
        },
        { status: 400 },
      )
    }

    const onList = new Set(list.matches.map((item) => item.traineeId))
    const matchable = pool().filter((trainee) => !onList.has(trainee.traineeId))
    const hasSkill = (trainee: AddableTrainee, part: string) =>
      trainee.skills.some((name) => name.toLowerCase().includes(part))
    const found = matchable
      .filter(
        (trainee) =>
          !search || trainee.fullName.toLowerCase().includes(search) || hasSkill(trainee, search),
      )
      .filter((trainee) => !cohortId || trainee.cohortId === cohortId)
      .filter((trainee) => !skill || hasSkill(trainee, skill))
      .filter(
        (trainee) =>
          minAttendance === null ||
          (trainee.attendanceRate !== null && trainee.attendanceRate >= minAttendance),
      )
      .filter((trainee) => !neverSent || trainee.group === 'A')
      .sort(
        (a, b) =>
          groupOrder[a.group] - groupOrder[b.group] ||
          b.jdSkills.length - a.jdSkills.length ||
          (b.attendanceRate ?? -1) - (a.attendanceRate ?? -1),
      )

    const cohorts = new Map<number, AddableCohort>()
    for (const trainee of matchable) {
      const cohort = cohorts.get(trainee.cohortId) ?? {
        cohortId: trainee.cohortId,
        cohortNumber: trainee.cohortNumber,
        trackName: trainee.trackName,
        trainees: 0,
      }
      cohort.trainees += 1
      cohorts.set(trainee.cohortId, cohort)
    }

    return HttpResponse.json({
      data: {
        minRate: mockMinRate(),
        trainees: found.slice(0, limit),
        total: found.length,
        matchable: matchable.length,
        cohorts: [...cohorts.values()].sort((a, b) => b.cohortId - a.cohortId),
      },
    })
  }),

  http.get('*/api/hiring-requests/:id/trainees/:traineeId', ({ params }) => {
    const list = lists.get(Number(params.id))
    if (!list) {
      return notFound()
    }
    const traineeId = Number(params.traineeId)
    const known =
      list.matches.find((item) => item.traineeId === traineeId) ??
      pool().find((trainee) => trainee.traineeId === traineeId)
    if (!known) {
      return HttpResponse.json({ error: 'Trainee not found.' }, { status: 404 })
    }
    return HttpResponse.json({
      data: profileOf(Number(params.id), traineeId, known.fullName, known.skills),
    })
  }),

  http.post('*/api/hiring-requests/:id/matches', async ({ params, request }) => {
    const list = lists.get(Number(params.id))
    if (!list) {
      return notFound()
    }
    if (!editable(list)) {
      return closedList(list)
    }
    const { traineeId } = (await request.json()) as { traineeId: number }
    const onList = list.matches.find((item) => item.traineeId === traineeId)
    if (onList) {
      return HttpResponse.json(
        {
          error:
            onList.status === 'Removed'
              ? 'This trainee is under Removed. Put them back from there.'
              : 'This trainee is already on the list.',
        },
        { status: 409 },
      )
    }
    const trainee = pool().find((item) => item.traineeId === traineeId)
    if (!trainee) {
      return HttpResponse.json({ error: 'Trainee not found.' }, { status: 404 })
    }

    nextMatchId += 1
    const added = match(nextMatchId, trainee.fullName, {
      ...trainee,
      source: 'Lead',
      aiScore: null,
      aiReason: null,
      createdAt: '2026-12-22 10:00:00',
    })
    list.request = { ...list.request, status: 'Matching' }
    list.matches = order([...list.matches, added])
    return HttpResponse.json({ data: current(list) }, { status: 201 })
  }),

  http.patch('*/api/matches/:id', async ({ params, request }) => {
    const matchId = Number(params.id)
    const list = [...lists.values()].find((item) =>
      item.matches.some((row) => row.matchId === matchId),
    )
    if (!list) {
      return HttpResponse.json({ error: 'Match not found.' }, { status: 404 })
    }
    if (!editable(list)) {
      return closedList(list)
    }
    const { status } = (await request.json()) as { status: 'Removed' | 'Suggested' }
    const row = list.matches.find((item) => item.matchId === matchId)!
    if (row.status !== 'Suggested' && row.status !== 'Removed') {
      return HttpResponse.json(
        { error: 'This trainee was already sent to the company, so they stay on the list.' },
        { status: 409 },
      )
    }
    list.matches = order(
      list.matches.map((item) => (item.matchId === matchId ? { ...item, status } : item)),
    )
    return HttpResponse.json({ data: current(list) })
  }),

  // SCRUM-36: every Suggested trainee becomes Sent, and the request too
  http.post('*/api/hiring-requests/:id/matching/send', async ({ params, request }) => {
    const list = lists.get(Number(params.id))
    const body = (await request.json()) as { traineeIds?: unknown }
    const confirmed = body.traineeIds
    if (
      !Array.isArray(confirmed) ||
      confirmed.length === 0 ||
      !confirmed.every((id) => Number.isInteger(id) && id > 0) ||
      new Set(confirmed).size !== confirmed.length
    ) {
      return HttpResponse.json(
        {
          error: 'Validation failed.',
          details: [{ field: 'traineeIds', message: 'Send the list of trainees you confirmed.' }],
        },
        { status: 400 },
      )
    }
    if (!list) {
      return notFound()
    }
    if (list.request.status === 'Sent') {
      return HttpResponse.json({ error: 'This list was already sent.' }, { status: 409 })
    }
    if (!editable(list)) {
      return HttpResponse.json(
        {
          error: `This request is ${list.request.status.toLowerCase()}, so its list can't be sent.`,
        },
        { status: 409 },
      )
    }
    const now = list.matches
      .filter((item) => item.status === 'Suggested')
      .map((item) => item.traineeId)
    const sent = now.length
    // Like the server: only the exact list the dialog showed is sent (nobody left counts too)
    const same =
      now.length === confirmed.length && now.every((id) => (confirmed as number[]).includes(id))
    if (!same) {
      return HttpResponse.json(
        { error: 'The list changed since you opened it. Check the names and send again.' },
        { status: 409 },
      )
    }
    list.request = { ...list.request, status: 'Sent' }
    list.matches = list.matches.map((item) =>
      item.status === 'Suggested'
        ? { ...item, status: 'Sent', sentAt: '2026-12-22 14:30:00' }
        : item,
    )
    const answer: SentList = { ...current(list), sent }
    return HttpResponse.json({ data: answer })
  }),
]

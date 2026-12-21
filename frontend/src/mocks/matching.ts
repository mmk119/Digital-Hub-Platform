// Fake answers for the AI matching module (SCRUM-34), the same requests as mocks/hiringRequests.ts.
// Owner: Mohammad. Request 2 is Open with no list, 4 is Matching with a list, 3 was Sent.

import { delay, http, HttpResponse } from 'msw'
import type {
  Match,
  MatchingList,
  MatchingRequest,
  MatchingRun,
} from '../pages/matching/matchingTypes'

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

function seed(): Map<number, MatchingList> {
  return new Map([
    // Needs 4, so a run keeps all 6 of the ranked list (4 + 2)
    [2, { request: request(2, 'Phoenician Pay', 'Backend developer', 4, 'Open'), matches: [] }],
    [
      3,
      {
        request: request(3, 'Tyre Tech Labs', 'Junior React developer', 3, 'Sent'),
        matches: [
          match(31, 'Aya Mustafa', { status: 'Sent', sentAt: '2026-12-13 12:00:00' }),
          match(32, 'Hadi Barakat', {
            source: 'Lead',
            aiScore: null,
            aiReason: null,
            status: 'Sent',
            sentAt: '2026-12-13 12:00:00',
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

let lists = seed()
let aiFails = false

// Tests call this so every test starts from the same lists
export function resetMockMatching(): void {
  lists = seed()
  aiFails = false
}

// The next run answers like the real API when OpenAI fails
export function failNextMatchingRun(): void {
  aiFails = true
}

const notFound = () => HttpResponse.json({ error: 'Hiring request not found.' }, { status: 404 })

export const matchingHandlers = [
  http.get('*/api/hiring-requests/:id/matches', ({ params }) => {
    const list = lists.get(Number(params.id))
    return list ? HttpResponse.json({ data: list }) : notFound()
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
      ...list,
      run: {
        usedAi,
        candidates: scoredCount,
        suggested: fresh.length,
        message: usedAi ? null : "The AI didn't answer, so this list uses the matching rules only.",
      },
    }
    return HttpResponse.json({ data: answer })
  }),
]

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { overviewMock } from '../../mocks/overview'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'
import { cohortNumbers, greeting, joinNames, plural, type Overview } from './overviewTypes'

const DIRECTOR = 1
const ADMIN = 2

// Answers GET /api/overview with this page instead of the seed one
function answer(overview: Overview) {
  server.use(http.get('*/api/overview', () => HttpResponse.json({ data: overview })))
}

async function renderOverview(userId = DIRECTOR) {
  renderApp('/overview', userId)
  await screen.findByRole('group', { name: 'Today at a glance' })
}

const section = (name: string) => within(screen.getByRole('region', { name }))

function stat(label: string) {
  const card = within(screen.getByRole('group', { name: 'Today at a glance' }))
    .getByText(label)
    .closest('div')
  if (!card) throw new Error(`No ${label} card`)
  return card.textContent
}

describe('overview page', () => {
  it('greets the director and shows the four cards with the numbers the API counted', async () => {
    await renderOverview()

    expect(screen.getByText(/^Good (morning|afternoon|evening), Joseph$/)).toBeInTheDocument()
    expect(stat('Trainees in training')).toBe('Trainees in training18Cohort 4')
    expect(stat("Today's attendance")).toBe(
      "Today's attendanceNot taken yetTrainers take it in the morning",
    )
    expect(stat('Open hiring requests')).toBe('Open hiring requests32 waiting for matching')
    expect(stat('Placed this year')).toBe('Placed this year52 kept, 1 in internship')
  })

  it('lists the cohorts with a link to each, and says when one has no trainees yet', async () => {
    await renderOverview()

    const table = within(screen.getByRole('table', { name: 'Cohorts' }))
    expect(table.getByRole('link', { name: 'Cohort 4' })).toHaveAttribute('href', '/cohorts/4')
    expect(table.getByText('Oct 15, 2026 to Feb 12, 2027')).toBeInTheDocument()
    expect(table.getByText('No trainees yet')).toBeInTheDocument()
    expect(section('Cohorts').getByRole('link', { name: 'View all cohorts' })).toHaveAttribute(
      'href',
      '/cohorts',
    )
  })

  it('draws the week for each cohort in training, and reads it out for screen readers', async () => {
    await renderOverview()

    const week = section('Attendance this week')
    expect(week.getByText('Cohort 4, present or late out of 18 trainees')).toBeInTheDocument()
    expect(week.getByText('17 of 18')).toBeInTheDocument()
    expect(week.getByText('16 of 18')).toBeInTheDocument()
    expect(
      week.getByRole('img', {
        name: /^Cohort 4 attendance this week: Monday 17 of 18, Tuesday 16 of 18, Wednesday not taken yet/,
      }),
    ).toBeInTheDocument()
  })

  it('shows what needs attention, each with a link to fix it', async () => {
    await renderOverview()

    const list = section('Needs attention')
    expect(list.getByText('40%')).toBeInTheDocument()
    expect(list.getByText('Attendance is below the 80% minimum.')).toBeInTheDocument()
    expect(list.getByRole('link', { name: "View Bilal's attendance" })).toHaveAttribute(
      'href',
      '/trainees/24',
    )
    expect(list.getByText('2 waiting')).toBeInTheDocument()
    expect(
      list.getByText('Lina Haddad and Dana Fares are waiting for an answer.'),
    ).toBeInTheDocument()
    expect(list.getByRole('link', { name: 'Review absence requests' })).toHaveAttribute(
      'href',
      '/absence-requests',
    )
    expect(list.getByText('NextStep EdTech request')).toBeInTheDocument()
    expect(
      list.getByText('Full stack trainee developer, 2 needed. Waiting for matching.'),
    ).toBeInTheDocument()
    expect(
      list
        .getAllByRole('link', { name: 'Open the matching list' })
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/matching/6', '/matching/5'])
  })

  it('shows the latest placements and a link to the board', async () => {
    await renderOverview()

    const placements = section('Recent placements')
    expect(placements.getByText('Fadi Issa')).toBeInTheDocument()
    expect(placements.getByText('Olive Cloud, since Oct 19, 2026')).toBeInTheDocument()
    expect(placements.getByText('In internship')).toBeInTheDocument()
    expect(placements.getByRole('link', { name: 'Open the placement board' })).toHaveAttribute(
      'href',
      '/placements',
    )
  })

  it('shows the admin the same page without the hiring and placement parts', async () => {
    await renderOverview(ADMIN)

    expect(screen.getByText(/, Razan$/)).toBeInTheDocument()
    expect(screen.queryByText('Open hiring requests')).not.toBeInTheDocument()
    expect(screen.queryByText('Placed this year')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Recent placements' })).not.toBeInTheDocument()
    expect(screen.queryByText('NextStep EdTech request')).not.toBeInTheDocument()
    expect(section('Needs attention').getByText('Bilal Odeh')).toBeInTheDocument()
    expect(stat('Trainees in training')).toBe('Trainees in training18Cohort 4')
  })

  it("shows today's marks once a trainer takes attendance, and the cohorts still waiting", async () => {
    answer({
      ...overviewMock,
      traineesInTraining: {
        total: 30,
        cohorts: [
          { cohortId: 4, cohortNumber: 4, trackName: 'Full stack' },
          { cohortId: 6, cohortNumber: 6, trackName: 'Mobile development' },
        ],
      },
      today: {
        date: '2026-12-23',
        presentOrLate: 16,
        absent: 1,
        excused: 1,
        total: 18,
        notTakenCohorts: [6],
      },
    })
    await renderOverview()

    expect(stat('Trainees in training')).toBe('Trainees in training30Cohorts 4 and 6')
    expect(stat("Today's attendance")).toBe(
      "Today's attendance16 of 181 absent, 1 excused, Cohort 6 not taken yet",
    )
  })

  it('says when there is nothing to show instead of leaving empty boxes', async () => {
    answer({
      ...overviewMock,
      traineesInTraining: { total: 0, cohorts: [] },
      week: [],
      openHiringRequests: { total: 0, waitingForMatching: 0 },
      needsAttention: {
        minRate: 80,
        lowAttendance: { total: 0, items: [] },
        absenceRequests: { total: 0, items: [] },
        waitingForMatching: { total: 0, items: [] },
      },
      recentPlacements: [],
    })
    await renderOverview()

    expect(stat('Trainees in training')).toBe('Trainees in training0No cohort in training now')
    expect(stat('Open hiring requests')).toBe('Open hiring requests0None waiting for matching')
    expect(
      section('Attendance this week').getByText('No cohort in training right now'),
    ).toBeInTheDocument()
    expect(section('Needs attention').getByText('Nothing needs attention')).toBeInTheDocument()
    expect(section('Recent placements').getByText('No placements yet')).toBeInTheDocument()
  })

  it('counts what the lists leave out past the first five', async () => {
    const trainee = (traineeId: number) => ({
      traineeId,
      fullName: `Trainee ${traineeId}`,
      cohortId: 4,
      cohortNumber: 4,
      rate: 10,
    })
    const request = (absenceRequestId: number) => ({
      absenceRequestId,
      traineeId: absenceRequestId,
      fullName: `Trainee ${absenceRequestId}`,
      startDate: '2026-12-30',
      endDate: '2026-12-30',
    })
    answer({
      ...overviewMock,
      needsAttention: {
        ...overviewMock.needsAttention,
        lowAttendance: { total: 7, items: [1, 2, 3, 4, 5].map(trainee) },
        absenceRequests: { total: 7, items: [1, 2, 3, 4, 5].map(request) },
      },
    })
    await renderOverview()

    const list = section('Needs attention')
    expect(list.getByText('2 more trainees below 80% attendance.')).toBeInTheDocument()
    expect(list.getByRole('link', { name: 'Open the attendance register' })).toHaveAttribute(
      'href',
      '/register',
    )
    expect(
      list.getByText(
        'Trainee 1, Trainee 2, Trainee 3, Trainee 4, Trainee 5 and 2 others are waiting for an answer.',
      ),
    ).toBeInTheDocument()
  })

  it('shows the cards loading, then an error with a way to try again', async () => {
    let calls = 0
    server.use(
      http.get('*/api/overview', () => {
        calls += 1
        return calls === 1
          ? HttpResponse.json({ error: 'Internal server error.' }, { status: 500 })
          : HttpResponse.json({ data: overviewMock })
      }),
    )
    const browser = userEvent.setup()
    renderApp('/overview', DIRECTOR)

    expect(await screen.findByRole('status', { name: 'Loading the overview' })).toBeInTheDocument()
    expect(await screen.findByText("We couldn't load the overview")).toBeInTheDocument()
    await browser.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('group', { name: 'Today at a glance' })).toBeInTheDocument()
  })
})

describe('overview words', () => {
  it('joins names the way a sentence does', () => {
    expect(joinNames(['Lina'])).toBe('Lina')
    expect(joinNames(['Lina', 'Dana'])).toBe('Lina and Dana')
    expect(joinNames(['Lina', 'Dana', 'Ali'])).toBe('Lina, Dana and Ali')
    expect(joinNames(['Lina', 'Dana'], 5)).toBe('Lina, Dana and 3 others')
    expect(joinNames(['Lina'], 2)).toBe('Lina and 1 other')
  })

  it('counts, names cohorts and greets by the hour', () => {
    expect(plural(1, 'trainee')).toBe('1 trainee')
    expect(plural(2, 'trainee')).toBe('2 trainees')
    expect(cohortNumbers([4])).toBe('Cohort 4')
    expect(cohortNumbers([4, 6])).toBe('Cohorts 4 and 6')
    expect(greeting(8)).toBe('Good morning')
    expect(greeting(13)).toBe('Good afternoon')
    expect(greeting(20)).toBe('Good evening')
  })
})

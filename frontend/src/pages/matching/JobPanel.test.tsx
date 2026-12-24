import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { JobPanel } from './JobPanel'
import {
  deadlineNote,
  fitBand,
  jdSkillCounts,
  type Match,
  type MatchingRequest,
} from './matchingTypes'

const longJd =
  'We build payment apps for shops in Lebanon. ' +
  'You will work on our API in Node.js and our dashboard in React. '.repeat(8) +
  'Java is a plus. The last line of the JD.'

function request(changes: Partial<MatchingRequest> = {}): MatchingRequest {
  return {
    hiringRequestId: 7,
    companyName: 'Phoenician Pay',
    companyField: 'Fintech',
    roleTitle: 'Backend developer',
    developersNeeded: 2,
    deadline: null,
    status: 'Matching',
    jdText: longJd,
    jdUrl: null,
    ...changes,
  }
}

function trainee(jdSkills: string[]): Match {
  return { jdSkills, skills: jdSkills } as Match
}

describe('job description panel', () => {
  it('folds a long JD, opens it, and has no PDF link for a pasted JD', async () => {
    const user = userEvent.setup()
    render(<JobPanel request={request()} matches={[]} />)

    expect(screen.queryByText(/The last line of the JD/)).not.toBeInTheDocument()
    const toggle = screen.getByRole('button', { name: 'Show the full JD' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await user.click(toggle)
    expect(screen.getByText(/The last line of the JD/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(screen.queryByRole('link', { name: 'Open the JD (PDF)' })).not.toBeInTheDocument()
  })

  it('marks the JD skills the trainees have as whole words only', async () => {
    const user = userEvent.setup()
    render(
      <JobPanel
        request={request({ jdUrl: '/api/hiring-requests/7/jd' })}
        matches={[trainee(['React', 'Node.js']), trainee(['React']), trainee(['Java'])]}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Show the full JD' }))

    // React is on 2 trainees, so it comes first
    const chips = screen.getAllByRole('listitem').map((chip) => chip.textContent)
    expect(chips).toEqual([
      'React · 2 trainees on the list',
      'Java · 1 trainee on the list',
      'Node.js · 1 trainee on the list',
    ])
    expect(screen.getAllByText('React', { selector: 'mark' })).toHaveLength(8)
    expect(screen.getAllByText('Java', { selector: 'mark' })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Open the JD (PDF)' })).toBeInTheDocument()
  })
})

describe('matching helpers', () => {
  it('puts a score in a fit band', () => {
    expect(fitBand(92).label).toBe('Strong fit')
    expect(fitBand(60).label).toBe('Good fit')
    expect(fitBand(59).label).toBe('Weak fit')
  })

  it('says how far the deadline is', () => {
    const today = new Date(2026, 11, 21)
    expect(deadlineNote('2026-12-21', today)).toBe('today')
    expect(deadlineNote('2026-12-22', today)).toBe('in 1 day')
    expect(deadlineNote('2027-01-15', today)).toBe('in 25 days')
    expect(deadlineNote('2026-12-18', today)).toBe('passed 3 days ago')
  })

  it('counts each JD skill once per trainee, whatever its letter case', () => {
    expect(jdSkillCounts([trainee(['react']), trainee(['React', 'SQL'])])).toEqual([
      { skill: 'react', count: 2 },
      { skill: 'SQL', count: 1 },
    ])
  })
})

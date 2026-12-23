import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'

const DIRECTOR = 1
const DAWI = 4 // trainer of cohorts 3 and 4

async function namesInTable() {
  const table = await screen.findByRole('table', { name: 'Trainees' })
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('rowheader')[0].textContent)
}

function rowOf(name: string) {
  const table = screen.getByRole('table', { name: 'Trainees' })
  return within(table)
    .getAllByRole('row')
    .find((row) => row.textContent?.includes(name))!
}

describe('trainees page', () => {
  it('lists every trainee with their rates, matching status and company', async () => {
    renderApp('/trainees', DIRECTOR)

    expect(await screen.findByText('9 trainees, 1 working, 2 under 80%')).toBeInTheDocument()
    expect(await namesInTable()).toEqual([
      'Ahmad Sweidan',
      'Aya Mustafa',
      'Bilal Odeh',
      'Fadi Issa',
      'Farah Bitar',
      'Jeneen Abou Laila',
      'Mohammad Kassem',
      'Salma Najjar',
      'Wael Tannous',
    ])

    // The name opens the profile
    expect(within(rowOf('Bilal Odeh')).getByRole('link', { name: 'Bilal Odeh' })).toHaveAttribute(
      'href',
      '/trainees/24',
    )
    // Under the minimum is red, and screen readers hear it too
    const bilalRate = within(rowOf('Bilal Odeh')).getByText('40%')
    expect(bilalRate.className).toContain('text-danger')
    expect(bilalRate).toHaveTextContent('40%, under the minimum')
    expect(within(rowOf('Bilal Odeh')).getByText('55.56%')).toBeInTheDocument()

    // The enrollment status sits under the cohort
    expect(within(rowOf('Bilal Odeh')).getByText('In training')).toBeInTheDocument()
    expect(within(rowOf('Farah Bitar')).getByText('Graduated')).toBeInTheDocument()
    expect(within(rowOf('Fadi Issa')).getByText('Working')).toBeInTheDocument()
    expect(within(rowOf('Fadi Issa')).getByText('Olive Cloud')).toBeInTheDocument()
    expect(within(rowOf('Aya Mustafa')).getByText('Waiting for an answer')).toBeInTheDocument()
    expect(within(rowOf('Ahmad Sweidan')).getByText('On a list')).toBeInTheDocument()
    expect(within(rowOf('Farah Bitar')).getByText('Not accepted')).toBeInTheDocument()
    expect(within(rowOf('Salma Najjar')).getByText('Not kept')).toBeInTheDocument()
    expect(within(rowOf('Wael Tannous')).getByText('Left')).toBeInTheDocument()
    expect(within(rowOf('Mohammad Kassem')).getByText('Never sent')).toBeInTheDocument()
    expect(within(rowOf('Mohammad Kassem')).getByText('None')).toBeInTheDocument()
    expect(within(rowOf('Jeneen Abou Laila')).getAllByText('No data yet')).toHaveLength(2)
  })

  it('filters Working and under 80%, says when nobody matches, and clears the filters', async () => {
    const user = userEvent.setup()
    renderApp('/trainees', DIRECTOR)
    await screen.findByText('9 trainees, 1 working, 2 under 80%')

    await user.selectOptions(screen.getByLabelText('Matching status'), 'Working')
    expect(await screen.findByText('1 trainee, 1 working, 0 under 80%')).toBeInTheDocument()
    expect(await namesInTable()).toEqual(['Fadi Issa'])

    await user.click(screen.getByRole('checkbox', { name: 'Under 80% attendance' }))
    expect(await screen.findByText('No trainees match these filters')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear the filters' }))
    expect(await screen.findByText('9 trainees, 1 working, 2 under 80%')).toBeInTheDocument()
    expect(screen.getByLabelText('Matching status')).toHaveValue('')
    expect(screen.getByRole('checkbox', { name: 'Under 80% attendance' })).not.toBeChecked()

    await user.click(screen.getByRole('checkbox', { name: 'Under 80% attendance' }))
    expect(await screen.findByText('2 trainees, 0 working, 2 under 80%')).toBeInTheDocument()
    expect(await namesInTable()).toEqual(['Bilal Odeh', 'Salma Najjar'])
  })

  it('filters by not working, cohort and name', async () => {
    const user = userEvent.setup()
    renderApp('/trainees', DIRECTOR)
    await screen.findByText('9 trainees, 1 working, 2 under 80%')

    await user.selectOptions(screen.getByLabelText('Matching status'), 'Not working')
    expect(await screen.findByText('8 trainees, 0 working, 2 under 80%')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Matching status'), 'All statuses')
    await user.selectOptions(await screen.findByLabelText('Cohort'), 'Cohort 4')
    expect(await screen.findByText('3 trainees, 0 working, 1 under 80%')).toBeInTheDocument()
    expect(await namesInTable()).toEqual(['Bilal Odeh', 'Jeneen Abou Laila', 'Mohammad Kassem'])

    await user.type(screen.getByLabelText('Search'), 'bil')
    expect(await screen.findByText('1 trainee, 0 working, 1 under 80%')).toBeInTheDocument()
  })

  it('shows a trainer only the trainees of their cohorts', async () => {
    renderApp('/trainees', DAWI)
    expect(await screen.findByText('6 trainees, 1 working, 1 under 80%')).toBeInTheDocument()
    const names = await namesInTable()
    expect(names).not.toContain('Farah Bitar')
    expect(names).not.toContain('Salma Najjar')
    expect(names).not.toContain('Wael Tannous')
  })

  it('shows the error and loads again with Try again', async () => {
    let fail = true
    server.use(
      http.get('*/api/trainees', () =>
        fail ? HttpResponse.json({ error: 'The server is down.' }, { status: 500 }) : undefined,
      ),
    )
    const user = userEvent.setup()
    renderApp('/trainees', DIRECTOR)

    // A server error never shows its own text, only the safe message
    expect(await screen.findByText(/Something went wrong on our side/)).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('9 trainees, 1 working, 2 under 80%')).toBeInTheDocument()
  })

  it('labels the filter and the count with the minimum the API sends', async () => {
    server.use(
      http.get('*/api/trainees', () =>
        HttpResponse.json({
          minRate: 90,
          data: [
            {
              userId: 10,
              fullName: 'Mohammad Kassem',
              email: 'mohammad.kassem@digitalhub.test',
              trackName: 'Full stack',
              enrollmentId: 10,
              cohortId: 4,
              cohortNumber: 4,
              joinedAt: '2026-10-15',
              leftAt: null,
              status: 'InTraining',
              attendanceRate: 85,
              absenceRate: 15,
              belowMinimum: true,
              matchingStatus: 'NeverSent',
              company: null,
            },
          ],
        }),
      ),
    )
    renderApp('/trainees', DIRECTOR)

    expect(await screen.findByText('1 trainee, 0 working, 1 under 90%')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Under 90% attendance' })).toBeInTheDocument()
    expect(within(rowOf('Mohammad Kassem')).getByText('85%').className).toContain('text-danger')
  })

  it('says when there are no trainees at all', async () => {
    server.use(http.get('*/api/trainees', () => HttpResponse.json({ data: [], minRate: 80 })))
    renderApp('/trainees', DIRECTOR)
    expect(await screen.findByText('No trainees yet')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear the filters' })).not.toBeInTheDocument()
  })
})

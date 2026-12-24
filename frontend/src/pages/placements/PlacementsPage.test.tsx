import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetPlacementMocks } from '../../mocks/placements'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'

beforeEach(() => {
  resetPlacementMocks()
})

async function renderPlacements(userId = 9) {
  const browser = userEvent.setup()

  renderApp('/placements', userId)

  await screen.findByRole('region', {
    name: 'Not matched yet',
  })

  return browser
}

function notMatchedColumn() {
  return within(
    screen.getByRole('region', {
      name: 'Not matched yet',
    }),
  )
}

function matchedColumn() {
  return within(
    screen.getByRole('region', {
      name: 'Matched, waiting for the company',
    }),
  )
}

function workingColumn() {
  return within(
    screen.getByRole('region', {
      name: 'Working now',
    }),
  )
}

function workingCard(name: string) {
  const card = workingColumn().getByRole('heading', { name }).closest('article')

  if (!card) {
    throw new Error('Working trainee card is missing.')
  }

  return within(card)
}

async function openOutcomeForm(browser: ReturnType<typeof userEvent.setup>, name = 'Fadi Issa') {
  await browser.click(
    screen.getByRole('button', {
      name: `Update outcome for ${name}`,
    }),
  )

  return within(
    await screen.findByRole('dialog', {
      name: 'Update outcome',
    }),
  )
}

describe('Placement board', () => {
  it('displays the three placement columns', async () => {
    await renderPlacements()

    expect(
      notMatchedColumn().getByRole('heading', {
        name: 'Not matched yet',
      }),
    ).toBeInTheDocument()

    expect(
      matchedColumn().getByRole('heading', {
        name: 'Matched, waiting for the company',
      }),
    ).toBeInTheDocument()

    expect(
      workingColumn().getByRole('heading', {
        name: 'Working now',
      }),
    ).toBeInTheDocument()
  })

  it('offers only cohort tracks in the track filter', async () => {
    await renderPlacements()

    const trackSelect = within(screen.getByLabelText('Track'))

    expect(
      trackSelect.getByRole('option', {
        name: 'All tracks',
      }),
    ).toBeInTheDocument()

    expect(
      trackSelect.getByRole('option', {
        name: 'Full stack',
      }),
    ).toBeInTheDocument()

    expect(
      trackSelect.getByRole('option', {
        name: 'Mobile development',
      }),
    ).toBeInTheDocument()

    expect(
      trackSelect.queryByRole('option', {
        name: 'English',
      }),
    ).not.toBeInTheDocument()

    expect(
      trackSelect.queryByRole('option', {
        name: 'Life skills',
      }),
    ).not.toBeInTheDocument()

    expect(trackSelect.getAllByRole('option')).toHaveLength(3)
  })

  it('displays one cohort track on trainee cards', async () => {
    await renderPlacements()

    const card = notMatchedColumn()
      .getByRole('heading', {
        name: 'Abdalaziz Hweidi',
      })
      .closest('article')

    if (!card) {
      throw new Error('Trainee card is missing.')
    }

    expect(within(card).getByText('Cohort 4 · Full stack')).toBeInTheDocument()

    expect(card).not.toHaveTextContent('Mobile development')

    expect(card).not.toHaveTextContent('English')

    expect(workingCard('Karim Aoun').getByText('Cohort 2 · Full stack')).toBeInTheDocument()
  })

  it('displays correct counts for each column', async () => {
    await renderPlacements()

    expect(notMatchedColumn().getByLabelText('8 cards')).toHaveTextContent('8')

    expect(matchedColumn().getByLabelText('2 cards')).toHaveTextContent('2')

    expect(workingColumn().getByLabelText('2 cards')).toHaveTextContent('2')
  })

  it('displays trainee, company, date and outcome information', async () => {
    await renderPlacements()

    expect(notMatchedColumn().getByText('Abdalaziz Hweidi')).toBeInTheDocument()

    expect(matchedColumn().getAllByText('Tyre Tech Labs')).toHaveLength(2)

    const card = workingCard('Karim Aoun')

    expect(card.getByText('Phoenician Pay')).toBeInTheDocument()

    expect(card.getByText('Start date: Jun 15, 2026')).toBeInTheDocument()

    expect(card.getByText('Kept')).toBeInTheDocument()
  })

  it('shows a neutral start date label for a scheduled placement', async () => {
    server.use(
      http.get('*/api/placements/overview', () =>
        HttpResponse.json({
          data: {
            notMatched: { count: 0, items: [] },
            matched: { count: 0, items: [] },
            working: {
              count: 1,
              items: [
                {
                  traineeId: 100,
                  traineeName: 'Jana',
                  cohortId: 6,
                  cohortNumber: 6,
                  trackId: 1,
                  trackName: 'Full stack',
                  placementId: 100,
                  matchId: 100,
                  hiringRequestId: 7,
                  companyId: 1,
                  companyName: 'Cedar Code Studio',
                  roleTitle: 'Junior developer',
                  startDate: '2026-12-28',
                  endDate: null,
                  outcome: 'InInternship',
                },
              ],
            },
          },
        }),
      ),
    )

    await renderPlacements()

    const card = workingCard('Jana')

    expect(card.getByText('Start date: Dec 28, 2026')).toBeInTheDocument()
    expect(card.queryByText('Started Dec 28, 2026')).not.toBeInTheDocument()
    expect(card.getByText('In internship')).toBeInTheDocument()
  })

  it('exports the board to Excel with the filters it shows', async () => {
    let seen = ''
    server.use(
      http.get('*/api/placements/overview/export', ({ request }) => {
        seen = new URL(request.url).search
        return new HttpResponse('xlsx', {
          headers: {
            'Content-Disposition': 'attachment; filename="Placements-Cohort-2-2026-12-23.xlsx"',
          },
        })
      }),
    )
    URL.createObjectURL = vi.fn(() => 'blob:file')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const browser = await renderPlacements()

    await browser.selectOptions(screen.getByLabelText('Cohort'), '2')
    await browser.click(screen.getByRole('button', { name: 'Export to Excel' }))

    await waitFor(() => expect(click).toHaveBeenCalledOnce())
    expect(seen).toBe('?cohortId=2')
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe(
      'Placements-Cohort-2-2026-12-23.xlsx',
    )
    expect(screen.getByRole('button', { name: 'Export to Excel' })).toBeEnabled()
    click.mockRestore()
  })

  it('filters the board by cohort', async () => {
    const browser = await renderPlacements()

    await browser.selectOptions(screen.getByLabelText('Cohort'), '2')

    await waitFor(() => {
      expect(notMatchedColumn().getByLabelText('1 cards')).toBeInTheDocument()
    })

    expect(notMatchedColumn().getByText('Lama Habib')).toBeInTheDocument()

    expect(matchedColumn().getByLabelText('0 cards')).toBeInTheDocument()

    expect(workingColumn().getByText('Karim Aoun')).toBeInTheDocument()

    expect(screen.queryByText('Fadi Issa')).not.toBeInTheDocument()
  })

  it('filters the board by cohort track', async () => {
    const browser = await renderPlacements()

    await browser.selectOptions(screen.getByLabelText('Track'), '2')

    expect(await screen.findByText('No unmatched trainees.')).toBeInTheDocument()

    expect(screen.getByText('No trainees waiting for an answer.')).toBeInTheDocument()

    expect(screen.getByText('No placement records.')).toBeInTheDocument()

    await browser.selectOptions(screen.getByLabelText('Track'), '1')

    await waitFor(() => {
      expect(notMatchedColumn().getByLabelText('8 cards')).toBeInTheDocument()
    })

    expect(matchedColumn().getByLabelText('2 cards')).toBeInTheDocument()

    expect(workingColumn().getByLabelText('2 cards')).toBeInTheDocument()
  })

  it('combines filters and shows empty columns', async () => {
    const browser = await renderPlacements()

    await browser.selectOptions(screen.getByLabelText('Cohort'), '2')

    await browser.selectOptions(screen.getByLabelText('Track'), '2')

    expect(await screen.findByText('No unmatched trainees.')).toBeInTheDocument()

    expect(screen.getByText('No trainees waiting for an answer.')).toBeInTheDocument()

    expect(screen.getByText('No placement records.')).toBeInTheDocument()
  })

  it('clears both filters and restores the full board', async () => {
    const browser = await renderPlacements()

    await browser.selectOptions(screen.getByLabelText('Cohort'), '2')

    await browser.selectOptions(screen.getByLabelText('Track'), '2')

    await screen.findByText('No placement records.')

    await browser.click(
      screen.getByRole('button', {
        name: 'Clear filters',
      }),
    )

    await waitFor(() => {
      expect(notMatchedColumn().getByLabelText('8 cards')).toBeInTheDocument()
    })

    expect(screen.getByLabelText('Cohort')).toHaveValue('')

    expect(screen.getByLabelText('Track')).toHaveValue('')
  })

  it('shows more trainees and collapses the list again', async () => {
    const browser = await renderPlacements()

    expect(notMatchedColumn().queryByText('Mahmoud Shibli')).not.toBeInTheDocument()

    await browser.click(
      notMatchedColumn().getByRole('button', {
        name: 'Show 2 more',
      }),
    )

    expect(notMatchedColumn().getByText('Mahmoud Shibli')).toBeInTheDocument()

    await browser.click(
      notMatchedColumn().getByRole('button', {
        name: 'Show less',
      }),
    )

    expect(notMatchedColumn().queryByText('Mahmoud Shibli')).not.toBeInTheDocument()
  })
})

describe('Placement outcome form', () => {
  it('displays the formatted placement start date', async () => {
    const browser = await renderPlacements()
    const dialog = await openOutcomeForm(browser)

    expect(dialog.getByText('Start date: Oct 19, 2026')).toBeInTheDocument()
  })

  it('opens the form with the existing placement information', async () => {
    const browser = await renderPlacements()

    const dialog = await openOutcomeForm(browser, 'Karim Aoun')

    expect(dialog.getByText('Karim Aoun')).toBeInTheDocument()

    expect(dialog.getByText('Phoenician Pay')).toBeInTheDocument()

    expect(dialog.getByLabelText('Outcome')).toHaveValue('Kept')

    expect(dialog.getByLabelText('End date')).toHaveValue('2026-12-11')
  })

  it('closes the form without saving when Cancel is clicked', async () => {
    const browser = await renderPlacements()
    const dialog = await openOutcomeForm(browser)

    await browser.selectOptions(dialog.getByLabelText('Outcome'), 'Kept')

    await browser.click(
      dialog.getByRole('button', {
        name: 'Cancel',
      }),
    )

    expect(
      screen.queryByRole('dialog', {
        name: 'Update outcome',
      }),
    ).not.toBeInTheDocument()

    expect(workingCard('Fadi Issa').getByText('In internship')).toBeInTheDocument()
  })

  it('updates an outcome to Kept and refreshes the board', async () => {
    const browser = await renderPlacements()
    const dialog = await openOutcomeForm(browser)

    await browser.selectOptions(dialog.getByLabelText('Outcome'), 'Kept')

    await browser.click(
      dialog.getByRole('button', {
        name: 'Save outcome',
      }),
    )

    await waitFor(() => {
      expect(workingCard('Fadi Issa').getByText('Kept')).toBeInTheDocument()
    })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('updates an outcome to Left with an end date', async () => {
    const browser = await renderPlacements()
    const dialog = await openOutcomeForm(browser)

    await browser.selectOptions(dialog.getByLabelText('Outcome'), 'Left')

    fireEvent.change(dialog.getByLabelText('End date'), {
      target: { value: '2026-12-20' },
    })

    await browser.click(
      dialog.getByRole('button', {
        name: 'Save outcome',
      }),
    )

    await waitFor(() => {
      expect(workingColumn().getByLabelText('1 cards')).toBeInTheDocument()
      expect(workingColumn().queryByRole('heading', { name: 'Fadi Issa' })).not.toBeInTheDocument()
    })

    expect(notMatchedColumn().queryByRole('heading', { name: 'Fadi Issa' })).not.toBeInTheDocument()
    expect(workingColumn().getByRole('heading', { name: 'Karim Aoun' })).toBeInTheDocument()
  })

  it('requires an end date for Left', async () => {
    const browser = await renderPlacements()
    const dialog = await openOutcomeForm(browser)

    await browser.selectOptions(dialog.getByLabelText('Outcome'), 'Left')

    await browser.click(
      dialog.getByRole('button', {
        name: 'Save outcome',
      }),
    )

    expect(dialog.getByText('An end date is required for this outcome.')).toBeInTheDocument()

    expect(dialog.getByLabelText('End date')).toHaveAttribute('aria-invalid', 'true')

    expect(dialog.getByRole('alert')).toHaveTextContent('Check the fields marked in red.')
  })

  it('requires an end date for NotKept', async () => {
    const browser = await renderPlacements()
    const dialog = await openOutcomeForm(browser)

    await browser.selectOptions(dialog.getByLabelText('Outcome'), 'NotKept')

    await browser.click(
      dialog.getByRole('button', {
        name: 'Save outcome',
      }),
    )

    expect(dialog.getByText('An end date is required for this outcome.')).toBeInTheDocument()
  })

  it('rejects an end date before the start date', async () => {
    const browser = await renderPlacements()
    const dialog = await openOutcomeForm(browser)

    fireEvent.change(dialog.getByLabelText('End date'), {
      target: { value: '2026-10-18' },
    })

    await browser.click(
      dialog.getByRole('button', {
        name: 'Save outcome',
      }),
    )

    expect(dialog.getByText('The end date must be on or after the start date.')).toBeInTheDocument()
  })

  it('allows an end date equal to the start date', async () => {
    const browser = await renderPlacements()
    const dialog = await openOutcomeForm(browser)

    await browser.selectOptions(dialog.getByLabelText('Outcome'), 'NotKept')

    fireEvent.change(dialog.getByLabelText('End date'), {
      target: { value: '2026-10-19' },
    })

    await browser.click(
      dialog.getByRole('button', {
        name: 'Save outcome',
      }),
    )

    await waitFor(() => {
      expect(workingColumn().getByLabelText('1 cards')).toBeInTheDocument()
      expect(workingColumn().queryByRole('heading', { name: 'Fadi Issa' })).not.toBeInTheDocument()
    })

    expect(notMatchedColumn().queryByRole('heading', { name: 'Fadi Issa' })).not.toBeInTheDocument()
  })
})

describe('Placement error handling', () => {
  it('displays an error and retries loading the board', async () => {
    let attempts = 0

    server.use(
      http.get('*/api/placements/overview', () => {
        attempts += 1

        if (attempts === 1) {
          return HttpResponse.json({ error: 'Could not load placements.' }, { status: 503 })
        }

        return HttpResponse.json({
          data: {
            notMatched: { count: 0, items: [] },
            matched: { count: 0, items: [] },
            working: { count: 0, items: [] },
          },
        })
      }),
    )

    const browser = userEvent.setup()

    renderApp('/placements', 9)

    expect(
      await screen.findByRole('button', {
        name: 'Try again',
      }),
    ).toBeInTheDocument()

    await browser.click(
      screen.getByRole('button', {
        name: 'Try again',
      }),
    )

    expect(await screen.findByText('No placement records.')).toBeInTheDocument()
  })

  it('displays field validation errors from the server', async () => {
    server.use(
      http.put('*/api/placements/:id', () =>
        HttpResponse.json(
          {
            error: 'Validation failed.',
            details: [
              {
                field: 'endDate',
                message: 'The supplied date is invalid.',
              },
            ],
          },
          { status: 400 },
        ),
      ),
    )

    const browser = await renderPlacements()
    const dialog = await openOutcomeForm(browser)

    await browser.click(
      dialog.getByRole('button', {
        name: 'Save outcome',
      }),
    )

    expect(await dialog.findByText('The supplied date is invalid.')).toBeInTheDocument()

    expect(dialog.getByRole('alert')).toHaveTextContent('Check the fields marked in red.')
  })

  it('displays an active placement conflict without closing the form', async () => {
    server.use(
      http.put('*/api/placements/:id', () =>
        HttpResponse.json(
          {
            error: 'This trainee already has an active placement.',
          },
          { status: 409 },
        ),
      ),
    )

    const browser = await renderPlacements()
    const dialog = await openOutcomeForm(browser)

    await browser.click(
      dialog.getByRole('button', {
        name: 'Save outcome',
      }),
    )

    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'This trainee already has an active placement.',
    )

    expect(
      dialog.getByRole('button', {
        name: 'Save outcome',
      }),
    ).toBeEnabled()

    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('Placement permissions', () => {
  it('allows the Director to manage placements', async () => {
    await renderPlacements(1)

    expect(
      screen.getByRole('button', {
        name: 'Update outcome for Karim Aoun',
      }),
    ).toBeEnabled()
  })

  for (const person of [
    { id: 2, role: 'Admin' },
    { id: 3, role: 'Lead trainer' },
    { id: 4, role: 'Regular trainer' },
    { id: 12, role: 'Trainee' },
  ]) {
    it(`denies placement access to ${person.role}`, async () => {
      renderApp('/placements', person.id)

      expect(
        await screen.findByRole('heading', {
          name: "You don't have access to this page",
        }),
      ).toBeInTheDocument()

      expect(
        screen.queryByRole('region', {
          name: 'Working now',
        }),
      ).not.toBeInTheDocument()
    })
  }
})

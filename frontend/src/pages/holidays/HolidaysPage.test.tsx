// Holidays page (SCRUM-99): the list, the "Add a holiday" form and removing with a confirm.
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { resetMockHolidays } from '../../mocks/holidays'
import { renderApp } from '../../test/renderApp'
import { longDate, splitHolidays, todayInBeirut } from './holidayRules'

// A date as YYYY-MM-DD, days from today in Beirut
function fromToday(days: number) {
  const date = new Date(todayInBeirut() + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

const list = () => [
  { date: fromToday(40), name: 'Later Day' },
  { date: fromToday(-30), name: 'Old Day' },
  { date: fromToday(0), name: 'Today Day' },
  { date: fromToday(10), name: 'Soon Day' },
]

async function openPage(userId = 2) {
  resetMockHolidays(list())
  const view = renderApp('/holidays', userId)
  await screen.findByText('4 holidays, 3 upcoming')
  return view
}

const namesIn = (caption: string) =>
  within(screen.getByRole('table', { name: caption }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent)

const add = () => screen.getByRole('button', { name: 'Add holiday' })

test('splits the list: upcoming soonest first with today, then the past latest first', () => {
  const { upcoming, past } = splitHolidays(
    [
      { date: '2027-01-01', name: 'B' },
      { date: '2026-11-22', name: 'D' },
      { date: '2026-12-24', name: 'A' },
      { date: '2026-10-01', name: 'E' },
    ],
    '2026-12-24',
  )
  expect(upcoming.map((h) => h.name)).toEqual(['A', 'B'])
  expect(past.map((h) => h.name)).toEqual(['D', 'E'])
  expect(longDate('2026-12-25')).toBe('Friday, December 25, 2026')
})

test('shows upcoming holidays first, then the past ones', async () => {
  await openPage()
  expect(namesIn('Upcoming holidays')).toEqual(['Today Day', 'Soon Day', 'Later Day'])
  expect(namesIn('Past holidays')).toEqual(['Old Day'])
})

test('keeps "Add holiday" off until the date and a real name are there', async () => {
  await openPage()
  expect(add()).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: fromToday(60) } })
  await waitFor(() => expect(add()).toBeDisabled())
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: '   ' } })
  expect(await screen.findByText('Write the name of the holiday.')).toBeInTheDocument()
  expect(add()).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Labour Day' } })
  await waitFor(() => expect(add()).toBeEnabled())
})

test('shows the 409 under the date, and clears it when the date changes', async () => {
  await openPage()
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: fromToday(10) } })
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Again' } })
  await waitFor(() => expect(add()).toBeEnabled())
  fireEvent.click(add())
  const date = screen.getByLabelText('Date')
  await waitFor(() => expect(date).toHaveAccessibleDescription('This day is already a holiday.'))
  expect(date).toHaveAttribute('aria-invalid', 'true')
  expect(add()).toBeDisabled()
  fireEvent.change(date, { target: { value: fromToday(11) } })
  await waitFor(() =>
    expect(date).not.toHaveAccessibleDescription('This day is already a holiday.'),
  )
  await waitFor(() => expect(add()).toBeEnabled())
})

test('adds a holiday: the form empties and the list refreshes', async () => {
  await openPage()
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: fromToday(20) } })
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  Labour Day  ' } })
  await waitFor(() => expect(add()).toBeEnabled())
  fireEvent.click(add())
  await screen.findByText(`Labour Day added for ${longDate(fromToday(20))}.`)
  expect(screen.getByLabelText('Name')).toHaveValue('')
  expect(screen.getByLabelText('Date')).toHaveValue('')
  // The empty form is checked again right after the reset
  await waitFor(() => expect(add()).toBeDisabled())
  await screen.findByText('5 holidays, 4 upcoming')
  expect(namesIn('Upcoming holidays')).toEqual(['Today Day', 'Soon Day', 'Labour Day', 'Later Day'])
})

test('removes a holiday only after the confirm', async () => {
  await openPage()
  const remove = () =>
    within(screen.getByRole('table', { name: 'Upcoming holidays' })).getByRole('button', {
      name: `Remove Soon Day, ${longDate(fromToday(10))}`,
    })
  fireEvent.click(remove())
  let dialog = await screen.findByRole('alertdialog', { name: 'Remove Soon Day?' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Keep it' }))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(namesIn('Upcoming holidays')).toContain('Soon Day')

  fireEvent.click(remove())
  dialog = await screen.findByRole('alertdialog', { name: 'Remove Soon Day?' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Remove holiday' }))
  await screen.findByText('3 holidays, 2 upcoming')
  expect(namesIn('Upcoming holidays')).toEqual(['Today Day', 'Later Day'])
  screen.getByText(`Soon Day removed. Attendance can be taken on ${longDate(fromToday(10))}.`)
})

test('the director can open it, a trainer and a trainee cannot', async () => {
  const director = await openPage(1)
  director.unmount()
  for (const userId of [3, 12]) {
    const view = renderApp('/holidays', userId)
    await screen.findByText("You don't have access to this page")
    view.unmount()
  }
})

// SCRUM-35: the lead removes and puts back trainees, adds anyone the AI missed, and reads each CV.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { sendMockList } from '../../mocks/matching'
import { setMockMinRate } from '../../mocks/settings'
import { renderApp } from '../../test/renderApp'
import { selectionNote } from './matchingTypes'

const RIM = 3

async function names(region: string) {
  const section = await screen.findByRole('region', { name: region })
  return within(section)
    .queryAllByRole('listitem', { name: /^\d+\. / })
    .map((item) => item.getAttribute('aria-label')?.replace(/^\d+\. /, ''))
}

// Request 4 needs 2: Mohammad and Jeneen (AI), and Lina (added by the lead)
async function openRequest4() {
  renderApp('/matching/4', RIM)
  await screen.findByRole('heading', { name: 'Phoenician Pay: Full stack developer' })
}

describe('Editing the matching list', () => {
  it('removes a trainee, keeps the focus on them, and Undo puts them back', async () => {
    const user = userEvent.setup()
    await openRequest4()

    expect(screen.getByText('3 selected')).toBeInTheDocument()
    expect(screen.getByText("1 backup in case one isn't accepted.")).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove Mohammad Kassem from the list' }))

    expect(await names('Removed')).toEqual(['Mohammad Kassem'])
    expect(await names('Top picks')).toEqual(['Jeneen Abou Laila', 'Lina Haddad'])
    expect(screen.getByText('Removed Mohammad Kassem from the list.')).toBeInTheDocument()
    expect(screen.getByText('2 selected')).toBeInTheDocument()
    expect(screen.getByText('Every place has a trainee.')).toBeInTheDocument()
    // The card moved, and its button kept the focus
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Put back on the list: Mohammad Kassem' }),
      ).toHaveFocus(),
    )

    await user.click(screen.getByRole('button', { name: 'Undo' }))

    expect(await screen.findByText('Mohammad Kassem is back on the list.')).toBeInTheDocument()
    expect(await names('Top picks')).toEqual(['Mohammad Kassem', 'Jeneen Abou Laila'])
    expect(screen.queryByRole('region', { name: 'Removed' })).not.toBeInTheDocument()
    expect(screen.getByText('3 selected')).toBeInTheDocument()
  })

  it('warns when fewer trainees are selected than the company needs', async () => {
    const user = userEvent.setup()
    await openRequest4()

    await user.click(screen.getByRole('button', { name: 'Remove Lina Haddad from the list' }))
    await screen.findByText('Removed Lina Haddad from the list.')
    await user.click(screen.getByRole('button', { name: 'Remove Jeneen Abou Laila from the list' }))

    expect(await screen.findByText('Add 1 more to fill every place.')).toBeInTheDocument()
    expect(screen.getByText('1 selected')).toBeInTheDocument()
  })

  it('adds a trainee from the search with the keyboard, and keeps the focus in the box', async () => {
    const user = userEvent.setup()
    await openRequest4()

    const box = screen.getByRole('combobox', { name: 'Add a trainee' })
    await user.click(box)
    // Opened with nothing typed: the best fits not on the list, Rana first
    const listbox = screen.getByRole('listbox', { name: 'Trainees to add' })
    expect((await within(listbox).findAllByRole('option'))[0]).toHaveTextContent('Rana Khalil')
    expect(screen.getByText('Best fits not on the list')).toBeInTheDocument()
    // Trainees already on the list are not offered
    expect(within(listbox).queryByText('Lina Haddad')).not.toBeInTheDocument()

    await user.type(box, 'hiba')
    await waitFor(() => expect(within(listbox).getAllByRole('option')).toHaveLength(1))
    const hiba = within(listbox).getByRole('option')
    expect(hiba).toHaveTextContent('Hiba Mansour')
    expect(hiba).toHaveTextContent('Never sent to a company')
    expect(hiba).toHaveTextContent('92% attendance')

    // Enter does nothing until the arrows pick someone
    await user.keyboard('{Enter}')
    expect(screen.queryByText('Added Hiba Mansour to the list.')).not.toBeInTheDocument()

    await user.keyboard('{ArrowDown}{Enter}')

    expect(await screen.findByText('Added Hiba Mansour to the list.')).toBeInTheDocument()
    expect(await names('Backups')).toEqual(['Lina Haddad', 'Hiba Mansour'])
    const card = screen.getByRole('listitem', { name: '4. Hiba Mansour' })
    expect(within(card).getByText('Added by lead')).toBeInTheDocument()
    expect(screen.getByText('4 selected')).toBeInTheDocument()
    expect(box).toHaveValue('')
    expect(box).toHaveFocus()
    expect(box).toHaveAttribute('aria-expanded', 'false')

    // Searching again doesn't offer her any more
    await user.type(box, 'hiba')
    expect(
      await screen.findByText('Nobody to add for "hiba". Try another name or skill.'),
    ).toBeInTheDocument()
  })

  it('finds trainees by skill and adds one with a click', async () => {
    const user = userEvent.setup()
    await openRequest4()

    await user.type(screen.getByRole('combobox', { name: 'Add a trainee' }), 'django')
    const option = await screen.findByRole('option', { name: /Karim Nassar/ })
    await user.click(option)

    expect(await screen.findByText('Added Karim Nassar to the list.')).toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: '4. Karim Nassar' })).toBeInTheDocument()
  })

  it('flags attendance in the search and the CV with the minimum the list sent', async () => {
    setMockMinRate(96)
    const user = userEvent.setup()
    await openRequest4()

    // 95% passes 80 but not 96
    await user.click(screen.getByRole('combobox', { name: 'Add a trainee' }))
    const listbox = screen.getByRole('listbox', { name: 'Trainees to add' })
    const rana = (await within(listbox).findAllByRole('option'))[0]
    expect(within(rana).getByText('95% attendance')).toHaveClass('text-danger')
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('button', { name: 'View CV of Mohammad Kassem' }))
    const panel = await screen.findByRole('dialog', { name: "Mohammad Kassem's CV" })
    expect(within(panel).getByText('95%, under 96%')).toBeInTheDocument()
  })

  it('reads each CV in the panel, moves to the next trainee and removes from there', async () => {
    const user = userEvent.setup()
    await openRequest4()

    await user.click(screen.getByRole('button', { name: 'View CV of Mohammad Kassem' }))

    let panel = await screen.findByRole('dialog', { name: "Mohammad Kassem's CV" })
    expect(within(panel).getByText('Trainee 1 of 3 on this list')).toBeInTheDocument()
    expect(await within(panel).findByText(/A booking app with/)).toBeInTheDocument()
    // The JD skills are marked in the CV
    expect(within(panel).getAllByText('PostgreSQL', { selector: 'mark' }).length).toBeGreaterThan(0)
    expect(
      within(panel).getByRole('link', { name: 'mohammad.kassem@digitalhub.test' }),
    ).toHaveAttribute('href', 'mailto:mohammad.kassem@digitalhub.test')
    expect(within(panel).getByRole('button', { name: 'Previous trainee' })).toBeDisabled()

    await user.click(within(panel).getByRole('button', { name: 'Next trainee' }))
    panel = await screen.findByRole('dialog', { name: "Jeneen Abou Laila's CV" })
    expect(within(panel).getByText('Trainee 2 of 3 on this list')).toBeInTheDocument()

    await user.click(within(panel).getByRole('button', { name: 'Remove from the list' }))

    // The panel stays on her, says what happened, and the order doesn't jump
    expect(
      await within(panel).findByText('Removed Jeneen Abou Laila from the list.'),
    ).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Put back on the list' })).toBeInTheDocument()
    expect(within(panel).getByText('Trainee 2 of 3 on this list')).toBeInTheDocument()

    await user.click(within(panel).getByRole('button', { name: 'Previous trainee' }))
    expect(await screen.findByRole('dialog', { name: "Mohammad Kassem's CV" })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: "Close Mohammad Kassem's CV" }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await names('Removed')).toEqual(['Jeneen Abou Laila'])
  })

  it('says when a trainee has no CV, and links the PDF when there is one', async () => {
    const user = userEvent.setup()
    renderApp('/matching/2', RIM)

    await user.click(await screen.findByRole('button', { name: 'Run AI matching' }))
    await user.click(await screen.findByRole('button', { name: 'View CV of Maya Hamdan' }))
    let panel = await screen.findByRole('dialog', { name: "Maya Hamdan's CV" })
    expect(await within(panel).findByText("Maya hasn't uploaded a CV yet.")).toBeInTheDocument()

    await user.click(within(panel).getByRole('button', { name: 'Previous trainee' }))
    panel = await screen.findByRole('dialog', { name: "Rana Khalil's CV" })
    expect(
      await within(panel).findByRole('link', {
        name: "Open the PDF of Rana Khalil's CV, in a new tab",
      }),
    ).toHaveAttribute('href', '/api/hiring-requests/2/trainees/121/cv')
  })

  it('shows the error and the real list when the list was sent meanwhile', async () => {
    const user = userEvent.setup()
    await openRequest4()

    sendMockList(4)
    await user.click(screen.getByRole('button', { name: 'Remove Jeneen Abou Laila from the list' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "This list was already sent, so it can't change.",
    )
    expect(
      await screen.findByText(
        "This list was sent to the employment officer for Phoenician Pay, so it can't change.",
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Remove / })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Add a trainee' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Close this message' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('a sent list only lets the lead read the CVs', async () => {
    renderApp('/matching/3', RIM)

    expect(
      await screen.findByRole('button', { name: 'View CV of Aya Mustafa' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Remove / })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Put back/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Add a trainee' })).not.toBeInTheDocument()
    expect(screen.queryByText(/selected$/)).not.toBeInTheDocument()
  })
})

describe('Skills on a match card', () => {
  it('shows the top 5 for this role, and the more chip opens and closes the rest', async () => {
    const user = userEvent.setup()
    renderApp('/matching/2', RIM)
    await user.click(await screen.findByRole('button', { name: 'Run AI matching' }))

    const card = await screen.findByRole('listitem', { name: /^5\. / })
    const skills = within(card).getByRole('list', { name: 'Skills' })
    const chips = () =>
      within(skills)
        .getAllByRole('listitem')
        .filter((item) => !item.querySelector('button'))
    expect(chips()).toHaveLength(5)
    // The JD skills come first
    expect(chips()[0]).toHaveTextContent(/in the JD/)

    const more = within(card).getByRole('button', { name: /^Show 3 more skills of / })
    expect(more).toHaveTextContent('+3 more')
    expect(more).toHaveAttribute('aria-expanded', 'false')

    await user.click(more)
    expect(chips()).toHaveLength(8)
    const fewer = within(card).getByRole('button', { name: /^Show fewer skills of / })
    expect(fewer).toHaveTextContent('Show less')
    expect(fewer).toHaveAttribute('aria-expanded', 'true')

    await user.click(fewer)
    expect(chips()).toHaveLength(5)
  })
})

describe('selectionNote', () => {
  it('asks for more, says when every place is filled, then counts the backups', () => {
    expect(selectionNote(0, 2)).toEqual({ text: 'Add 2 more to fill every place.', tone: 'warn' })
    expect(selectionNote(2, 2)).toEqual({ text: 'Every place has a trainee.', tone: 'ok' })
    expect(selectionNote(3, 2).text).toBe("1 backup in case one isn't accepted.")
    expect(selectionNote(5, 2).text).toBe("3 backups in case one isn't accepted.")
  })
})

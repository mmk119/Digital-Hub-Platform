// SCRUM-36: the lead sends the final list to the employment officer from the bottom bar.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { addToMockListElsewhere, removeAllElsewhere, sendMockList } from '../../mocks/matching'
import { renderApp } from '../../test/renderApp'
import { sendNote } from './matchingTypes'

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

describe('Sending the matching list', () => {
  it('names everyone in the dialog, and Keep editing sends nothing', async () => {
    const user = userEvent.setup()
    await openRequest4()

    await user.click(screen.getByRole('button', { name: 'Send list to employment officer' }))

    const dialog = screen.getByRole('alertdialog', {
      name: 'Send 3 trainees to the employment officer for Phoenician Pay?',
    })
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Mohammad Kassem', 'Jeneen Abou Laila', 'Lina Haddad, added by lead'])
    expect(within(dialog).getByText('2 places, so 1 is a backup. The company picks.')).toBeVisible()

    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove Lina Haddad from the list' })).toBeVisible()
  })

  it('sends the list, then shows it read only with the Sent labels', async () => {
    const user = userEvent.setup()
    await openRequest4()

    await user.click(screen.getByRole('button', { name: 'Remove Lina Haddad from the list' }))
    await screen.findByText('Removed Lina Haddad from the list.')
    await user.click(screen.getByRole('button', { name: 'Send list to employment officer' }))

    const dialog = screen.getByRole('alertdialog', {
      name: 'Send 2 trainees to the employment officer for Phoenician Pay?',
    })
    expect(within(dialog).getByText('One for each of the 2 places.')).toBeVisible()
    expect(within(dialog).getByText(/The trainee you removed isn't sent\./)).toBeVisible()

    await user.click(within(dialog).getByRole('button', { name: 'Send list' }))

    expect(
      await screen.findByText('Sent 2 trainees to the employment officer for Phoenician Pay.'),
    ).toBeVisible()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByText('2 sent, 2 needed')).toBeVisible()
    expect(
      screen.getByText(
        "This list was sent to the employment officer for Phoenician Pay, so it can't change.",
      ),
    ).toBeVisible()

    const sentList = screen.getByRole('region', { name: 'Sent list' })
    expect(within(sentList).getAllByText('Sent on Dec 22, 2026')).toHaveLength(2)
    // Lina stays with the lead, never sent
    expect(
      within(screen.getByRole('region', { name: 'Removed' })).getByText('Lina Haddad'),
    ).toBeVisible()

    // Read only: no more editing, adding or sending, but the CVs still open
    expect(screen.queryByRole('button', { name: /^Remove / })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Add a trainee' })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Send list to employment officer' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'View CV of Mohammad Kassem' })).toBeVisible()
  })

  it('warns in the dialog when fewer trainees go than the company asked for', async () => {
    const user = userEvent.setup()
    await openRequest4()

    await user.click(screen.getByRole('button', { name: 'Remove Lina Haddad from the list' }))
    await screen.findByText('Removed Lina Haddad from the list.')
    await user.click(screen.getByRole('button', { name: 'Remove Jeneen Abou Laila from the list' }))
    await screen.findByText('Removed Jeneen Abou Laila from the list.')
    await user.click(screen.getByRole('button', { name: 'Send list to employment officer' }))

    const dialog = screen.getByRole('alertdialog', {
      name: 'Send 1 trainee to the employment officer for Phoenician Pay?',
    })
    expect(within(dialog).getByText("The company asked for 2. You're sending 1.")).toBeVisible()
    expect(within(dialog).getByText(/The 2 trainees you removed aren't sent\./)).toBeVisible()
  })

  it("can't send an empty list", async () => {
    const user = userEvent.setup()
    await openRequest4()

    for (const name of ['Lina Haddad', 'Jeneen Abou Laila', 'Mohammad Kassem']) {
      await user.click(screen.getByRole('button', { name: `Remove ${name} from the list` }))
      await screen.findByText(`Removed ${name} from the list.`)
    }

    expect(screen.getByRole('button', { name: 'Send list to employment officer' })).toBeDisabled()
    expect(screen.getByText('Add 2 more to fill every place.')).toBeVisible()
  })

  it('shows the error and the real list when the list was sent meanwhile', async () => {
    const user = userEvent.setup()
    await openRequest4()

    sendMockList(4)
    await user.click(screen.getByRole('button', { name: 'Send list to employment officer' }))
    await user.click(screen.getByRole('button', { name: 'Send list' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('This list was already sent.')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(
      await screen.findByText(
        "This list was sent to the employment officer for Phoenician Pay, so it can't change.",
      ),
    ).toBeVisible()
  })

  it('a list changed by another lead meanwhile: the dialog shows the new names to confirm again', async () => {
    const user = userEvent.setup()
    await openRequest4()

    await user.click(screen.getByRole('button', { name: 'Send list to employment officer' }))
    screen.getByRole('alertdialog', {
      name: 'Send 3 trainees to the employment officer for Phoenician Pay?',
    })

    // Another lead adds Hiba while this dialog is open
    addToMockListElsewhere(4, 201)
    await user.click(screen.getByRole('button', { name: 'Send list' }))

    // Nothing was sent: the dialog stays, says why, and now names all 4
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Send 4 trainees to the employment officer for Phoenician Pay?',
    })
    expect(
      within(dialog).getByText(
        'The list changed since you opened it. Check the names and send again.',
      ),
    ).toBeVisible()
    expect(within(dialog).getByText('Hiba Mansour')).toBeVisible()
    expect(screen.getByRole('listitem', { name: /Hiba Mansour/ })).toBeInTheDocument()

    // Confirming the new list sends it
    await user.click(within(dialog).getByRole('button', { name: 'Send list' }))
    expect(
      await screen.findByText('Sent 4 trainees to the employment officer for Phoenician Pay.'),
    ).toBeVisible()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('another lead removed everyone meanwhile: the dialog closes and the empty list shows', async () => {
    const user = userEvent.setup()
    await openRequest4()

    await user.click(screen.getByRole('button', { name: 'Send list to employment officer' }))
    removeAllElsewhere(4)
    await user.click(screen.getByRole('button', { name: 'Send list' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The list changed since you opened it. Check the names and send again.',
    )
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    // The page shows the list as it is now: everyone under Removed, nothing to send
    expect(await names('Removed')).toEqual(['Mohammad Kassem', 'Jeneen Abou Laila', 'Lina Haddad'])
    expect(screen.getByRole('button', { name: 'Send list to employment officer' })).toBeDisabled()
    expect(screen.getByText('0 selected')).toBeVisible()
  })

  it('a sent list shows each answer: waiting, accepted, removed', async () => {
    renderApp('/matching/3', RIM)

    const aya = await screen.findByRole('listitem', { name: /Aya Mustafa/ })
    expect(within(aya).getByText('Sent on Dec 13, 2026')).toBeVisible()

    const hadi = screen.getByRole('listitem', { name: /Hadi Barakat/ })
    expect(within(hadi).getByText('Accepted')).toBeVisible()

    const nour = screen.getByRole('listitem', { name: /Nour Awad/ })
    expect(within(nour).getByText('Removed')).toBeVisible()
  })
})

describe('sendNote', () => {
  it('compares the trainees sent with the places', () => {
    expect(sendNote(1, 3)).toBe("The company asked for 3. You're sending 1.")
    expect(sendNote(1, 1)).toBe('One trainee for the one place.')
    expect(sendNote(5, 3)).toBe('3 places, so 2 are backups. The company picks.')
  })
})

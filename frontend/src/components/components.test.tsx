import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { server } from '../mocks/server'
import { Button } from './Button'
import { ConfirmDialog } from './ConfirmDialog'
import { ExportButton } from './ExportButton'
import { FileDrop } from './FileDrop'
import { SidePanel } from './SidePanel'
import { StatusPill } from './StatusPill'
import { Table, type Column } from './Table'

interface Trainee {
  id: number
  name: string
  status: string
}

const columns: Column<Trainee>[] = [
  { key: 'name', header: 'Trainee' },
  { key: 'status', header: 'Status', render: (row) => <StatusPill status={row.status} /> },
]
const rows: Trainee[] = [
  { id: 1, name: 'Jeneen Abou Laila', status: 'Present' },
  { id: 2, name: 'Bilal Odeh', status: 'NotAccepted' },
]

describe('Table', () => {
  it('shows the rows as a table and as phone cards', () => {
    render(<Table caption="Trainees" columns={columns} rows={rows} rowKey={(row) => row.id} />)

    const table = screen.getByRole('table', { name: 'Trainees' })
    expect(within(table).getByRole('rowheader', { name: 'Jeneen Abou Laila' })).toBeInTheDocument()
    expect(within(table).getByText('Not accepted')).toBeInTheDocument()
    expect(
      within(screen.getByRole('list', { name: 'Trainees' })).getAllByRole('listitem'),
    ).toHaveLength(2)
  })

  it('shows loading, error with Try again, and empty', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    const { rerender } = render(
      <Table
        caption="Trainees"
        columns={columns}
        rows={undefined}
        rowKey={(row) => row.id}
        loading
      />,
    )
    expect(screen.getByRole('status', { name: 'Loading Trainees' })).toBeInTheDocument()

    rerender(
      <Table
        caption="Trainees"
        columns={columns}
        rows={undefined}
        rowKey={(row) => row.id}
        error="We couldn't reach the server."
        onRetry={onRetry}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledOnce()

    rerender(
      <Table
        caption="Trainees"
        columns={columns}
        rows={[]}
        rowKey={(row) => row.id}
        empty={{ title: 'No trainees in this cohort yet' }}
      />,
    )
    expect(
      screen.getByRole('heading', { name: 'No trainees in this cohort yet' }),
    ).toBeInTheDocument()
  })

  it('opens a row from its first cell', async () => {
    const user = userEvent.setup()
    const onRowClick = vi.fn()
    render(
      <Table
        caption="Trainees"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        onRowClick={onRowClick}
      />,
    )

    await user.click(within(screen.getByRole('table')).getByRole('button', { name: 'Bilal Odeh' }))
    expect(onRowClick).toHaveBeenCalledWith(rows[1])
  })
})

describe('Button', () => {
  it('blocks a second click while loading', () => {
    render(<Button loading>Save attendance</Button>)
    const button = screen.getByRole('button', { name: 'Save attendance' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
  })
})

describe('SidePanel', () => {
  function Example() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Add company
        </button>
        <SidePanel open={open} title="Add company" onClose={() => setOpen(false)}>
          <label>
            Company name
            <input />
          </label>
        </SidePanel>
      </>
    )
  }

  it('moves focus inside, closes on Escape, and gives focus back', async () => {
    const user = userEvent.setup()
    render(<Example />)
    const opener = screen.getByRole('button', { name: 'Add company' })

    await user.click(opener)
    const panel = screen.getByRole('dialog', { name: 'Add company' })
    expect(panel).toContainElement(document.activeElement as HTMLElement)

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('keeps Tab inside the panel', async () => {
    const user = userEvent.setup()
    render(<Example />)
    await user.click(screen.getByRole('button', { name: 'Add company' }))
    const panel = screen.getByRole('dialog', { name: 'Add company' })

    await user.tab()
    await user.tab()
    await user.tab()
    expect(panel).toContainElement(document.activeElement as HTMLElement)
  })
})

describe('ConfirmDialog', () => {
  it('says what will happen and calls the right handler', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(
      <ConfirmDialog
        open
        title="Send 4 trainees to Phoenician Pay?"
        confirmLabel="Send list"
        cancelLabel="Keep editing"
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        They will see the names right away.
      </ConfirmDialog>,
    )

    const dialog = screen.getByRole('alertdialog', { name: 'Send 4 trainees to Phoenician Pay?' })
    expect(dialog).toHaveAccessibleDescription('They will see the names right away.')
    await user.click(screen.getByRole('button', { name: 'Send list' }))
    expect(onConfirm).toHaveBeenCalledOnce()
    await user.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it("can't be closed while the request runs", async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    render(
      <ConfirmDialog
        open
        title="Turn off account?"
        confirmLabel="Turn off account"
        loading
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    )

    await user.keyboard('{Escape}')
    expect(onCancel).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Turn off account' })).toBeDisabled()
  })
})

describe('FileDrop', () => {
  function Example({ onFileChange }: { onFileChange: (file: File | null) => void }) {
    const [file, setFile] = useState<File | null>(null)
    return (
      <FileDrop
        label="CV"
        file={file}
        onFileChange={(next) => {
          setFile(next)
          onFileChange(next)
        }}
      />
    )
  }

  it('takes a PDF and can remove it', async () => {
    const user = userEvent.setup()
    const onFileChange = vi.fn()
    render(<Example onFileChange={onFileChange} />)

    const pdf = new File(['%PDF-1.4'], 'my-cv.pdf', { type: 'application/pdf' })
    await user.upload(screen.getByLabelText('CV'), pdf)
    expect(screen.getByText('my-cv.pdf')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove file' }))
    expect(onFileChange).toHaveBeenLastCalledWith(null)
    expect(screen.queryByText('my-cv.pdf')).not.toBeInTheDocument()
  })

  it('refuses a file that is not a PDF', async () => {
    const user = userEvent.setup({ applyAccept: false })
    const onFileChange = vi.fn()
    render(<Example onFileChange={onFileChange} />)

    await user.upload(
      screen.getByLabelText('CV'),
      new File(['hi'], 'cv.docx', { type: 'application/msword' }),
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Upload a PDF file.')
    expect(onFileChange).not.toHaveBeenCalled()
  })

  it('refuses a file over 5 MB', async () => {
    const user = userEvent.setup()
    const onFileChange = vi.fn()
    render(<Example onFileChange={onFileChange} />)

    const big = new File([new Uint8Array(6 * 1024 * 1024)], 'big.pdf', { type: 'application/pdf' })
    await user.upload(screen.getByLabelText('CV'), big)
    expect(screen.getByRole('alert')).toHaveTextContent('The file is bigger than 5 MB.')
    expect(onFileChange).not.toHaveBeenCalled()
  })
})

describe('ExportButton', () => {
  it('downloads the file with the filters', async () => {
    const user = userEvent.setup()
    let seen = ''
    server.use(
      http.get('*/api/cohorts/4/register/export', ({ request }) => {
        seen = new URL(request.url).search
        return new HttpResponse('xlsx', {
          headers: {
            'Content-Disposition': 'attachment; filename="Cohort-4-attendance-2026-12.xlsx"',
          },
        })
      }),
    )
    URL.createObjectURL = vi.fn(() => 'blob:file')
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    render(
      <ExportButton
        path="/cohorts/4/register/export"
        query={{ month: '2026-12' }}
        fileName="attendance.xlsx"
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Export to Excel' }))

    expect(await screen.findByRole('button', { name: 'Export to Excel' })).toBeEnabled()
    expect(seen).toBe('?month=2026-12')
    expect(click).toHaveBeenCalledOnce()
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe(
      'Cohort-4-attendance-2026-12.xlsx',
    )
    click.mockRestore()
  })

  it('waits before freeing the file, and stays off while the page has no file to make', async () => {
    const user = userEvent.setup()
    server.use(http.get('*/api/placements/overview/export', () => new HttpResponse('xlsx')))
    URL.createObjectURL = vi.fn(() => 'blob:file')
    const revoke = vi.fn()
    URL.revokeObjectURL = revoke
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const later = vi.spyOn(window, 'setTimeout')

    const { rerender } = render(
      <ExportButton path="/placements/overview/export" fileName="placements.xlsx" disabled />,
    )
    expect(screen.getByRole('button', { name: 'Export to Excel' })).toBeDisabled()

    rerender(<ExportButton path="/placements/overview/export" fileName="placements.xlsx" />)
    await user.click(screen.getByRole('button', { name: 'Export to Excel' }))
    await waitFor(() => expect(click).toHaveBeenCalledOnce())

    // No name from the server: the fallback name
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('placements.xlsx')
    // Freed later, not in the same moment as the click (Firefox and Safari would cancel it)
    expect(revoke).not.toHaveBeenCalled()
    const [free, wait] = later.mock.calls.find(([, ms]) => ms === 10_000)!
    expect(wait).toBe(10_000)
    ;(free as () => void)()
    expect(revoke).toHaveBeenCalledWith('blob:file')
    click.mockRestore()
    later.mockRestore()
  })

  it('shows the error when the export fails', async () => {
    const user = userEvent.setup()
    server.use(
      http.get('*/api/placements/overview/export', () =>
        HttpResponse.json({ error: "You don't have access to this." }, { status: 403 }),
      ),
    )

    render(<ExportButton path="/placements/overview/export" fileName="placements.xlsx" />)
    await user.click(screen.getByRole('button', { name: 'Export to Excel' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("You don't have access to this.")
  })
})

import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from '../../api/client'
import type { HiringRequestDetail } from './types'
import { resetCompanyMocks } from '../../mocks/companies'
import { resetHiringRequestMocks } from '../../mocks/hiringRequests'
import { server } from '../../mocks/server'
import { renderApp } from '../../test/renderApp'

beforeEach(() => {
  resetCompanyMocks()
  resetHiringRequestMocks()
})

afterEach(() => {
  vi.restoreAllMocks()
})

function createPdf() {
  return new File(['%PDF-1.4\nSample job description'], 'job-description.pdf', {
    type: 'application/pdf',
  })
}

async function renderForm(path = '/hiring-requests/new') {
  const browser = userEvent.setup({ applyAccept: false })
  const { router } = renderApp(path, 9)

  const dialog = await screen.findByRole('region', {
    name: 'Create hiring request',
  })

  const form = within(dialog)

  // Wait for the company options to finish loading.
  await form.findByRole('option', {
    name: 'Phoenician Pay',
  })

  return { browser, dialog, form, router }
}

async function fillValidForm(
  browser: ReturnType<typeof userEvent.setup>,
  form: ReturnType<typeof within>,
) {
  await browser.selectOptions(form.getByLabelText('Company *'), '2')

  await browser.type(form.getByLabelText('Role title *'), 'QA frontend developer')

  await browser.clear(form.getByLabelText('Trainees needed *'))

  await browser.type(form.getByLabelText('Trainees needed *'), '2')

  await browser.upload(form.getByLabelText('Job description (PDF) *'), createPdf())
  await waitFor(() =>
    expect(form.getByRole('button', { name: 'Create hiring request' })).toBeEnabled(),
  )
}

function mockCreatedRequest(deadline: string | null) {
  const data: HiringRequestDetail = {
    hiringRequestId: 6,
    companyId: 2,
    companyName: 'Phoenician Pay',
    roleTitle: 'QA frontend developer',
    developersNeeded: 2,
    deadline,
    status: 'Open',
    createdBy: 9,
    createdAt: '2026-12-20T09:00:00',
    sentCount: 0,
    acceptedCount: 0,
    jdUrl: '/api/hiring-requests/6/jd',
    warning: null,
  }

  server.use(http.get('*/api/hiring-requests/6', () => HttpResponse.json({ data })))

  return vi.spyOn(api, 'post').mockResolvedValueOnce({ data })
}

describe('New hiring request page', () => {
  it('displays all hiring request form fields', async () => {
    const { form } = await renderForm()

    expect(form.getByLabelText('Company *')).toBeInTheDocument()

    expect(form.getByLabelText('Role title *')).toBeInTheDocument()

    expect(form.getByLabelText('Trainees needed *')).toBeInTheDocument()

    expect(form.getByLabelText('Deadline')).toBeInTheDocument()

    expect(form.getByLabelText('Job description (PDF) *')).toBeInTheDocument()

    expect(
      form.getByRole('button', {
        name: 'Create hiring request',
      }),
    ).toBeDisabled()
  })

  it('uses the correct default form values', async () => {
    const { form } = await renderForm()

    expect(form.getByLabelText('Company *')).toHaveValue('')
    expect(form.getByLabelText('Role title *')).toHaveValue('')
    expect(form.getByLabelText('Trainees needed *')).toHaveValue(1)
    expect(form.getByLabelText('Deadline')).toHaveValue('')

    expect(form.getByText('PDF only, up to 5 MB.')).toBeInTheDocument()
  })

  it('preselects the company from the company profile link', async () => {
    const { form } = await renderForm('/hiring-requests/new?companyId=2')

    expect(form.getByLabelText('Company *')).toHaveValue('2')
  })

  it('prevents submission until the required fields and JD are valid', async () => {
    const { browser, form } = await renderForm()
    const post = vi.spyOn(api, 'post')
    const submit = form.getByRole('button', { name: 'Create hiring request' })
    expect(submit).toBeDisabled()
    await browser.selectOptions(form.getByLabelText('Company *'), '2')
    await browser.type(form.getByLabelText('Role title *'), 'QA frontend developer')
    expect(submit).toBeDisabled()
    await browser.upload(form.getByLabelText('Job description (PDF) *'), createPdf())
    await waitFor(() => expect(submit).toBeEnabled())
    expect(post).not.toHaveBeenCalled()
  })

  it('rejects zero trainees', async () => {
    const { browser, form } = await renderForm()

    const input = form.getByLabelText('Trainees needed *')

    await browser.clear(input)
    await browser.type(input, '0')

    expect(
      await form.findByText('Enter a whole number between 1 and 2147483647.'),
    ).toBeInTheDocument()
    expect(form.getByRole('button', { name: 'Create hiring request' })).toBeDisabled()
  })

  it('rejects a fractional number of trainees', async () => {
    const { browser, form } = await renderForm()

    const input = form.getByLabelText('Trainees needed *')

    await browser.clear(input)
    await browser.type(input, '1.5')

    expect(
      await form.findByText('Enter a whole number between 1 and 2147483647.'),
    ).toBeInTheDocument()
    expect(form.getByRole('button', { name: 'Create hiring request' })).toBeDisabled()
  })

  it('displays the selected PDF file', async () => {
    const { browser, form } = await renderForm()

    await browser.upload(form.getByLabelText('Job description (PDF) *'), createPdf())

    expect(form.getByText('job-description.pdf')).toBeInTheDocument()

    expect(form.getByRole('button', { name: 'Remove file' })).toBeInTheDocument()
  })

  it('removes the selected PDF file', async () => {
    const { browser, form } = await renderForm()

    await browser.upload(form.getByLabelText('Job description (PDF) *'), createPdf())

    await browser.click(form.getByRole('button', { name: 'Remove file' }))

    expect(form.queryByText('job-description.pdf')).not.toBeInTheDocument()

    expect(form.getByRole('button', { name: 'Choose a file' })).toBeInTheDocument()
  })

  it('rejects a non-PDF file', async () => {
    const { browser, form } = await renderForm()

    const file = new File(['Invalid file'], 'job-description.txt', { type: 'text/plain' })

    await browser.upload(form.getByLabelText('Job description (PDF) *'), file)

    expect(form.getByText('Upload a PDF file.')).toBeInTheDocument()

    expect(form.queryByText('job-description.txt')).not.toBeInTheDocument()
  })

  it('rejects a PDF larger than 5 MB', async () => {
    const { browser, form } = await renderForm()

    const file = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large-job-description.pdf', {
      type: 'application/pdf',
    })

    await browser.upload(form.getByLabelText('Job description (PDF) *'), file)

    expect(form.getByText('The file is bigger than 5 MB.')).toBeInTheDocument()

    expect(form.queryByText('large-job-description.pdf')).not.toBeInTheDocument()
  })

  it('creates a hiring request with FormData and opens its details', async () => {
    const { browser, form, router } = await renderForm()

    const post = mockCreatedRequest('2027-01-30')

    await fillValidForm(browser, form)

    fireEvent.change(form.getByLabelText('Deadline'), {
      target: { value: '2027-01-30' },
    })

    await browser.click(
      form.getByRole('button', {
        name: 'Create hiring request',
      }),
    )

    expect(
      await screen.findByRole('heading', {
        name: 'QA frontend developer',
      }),
    ).toBeInTheDocument()

    expect(router.state.location.pathname).toBe('/hiring-requests/6')

    expect(post).toHaveBeenCalledTimes(1)
    expect(post.mock.calls[0]?.[0]).toBe('/hiring-requests')

    const body = post.mock.calls[0]?.[1]

    expect(body).toBeInstanceOf(FormData)

    if (!(body instanceof FormData)) {
      throw new Error('Expected a multipart form body.')
    }

    expect(body.get('companyId')).toBe('2')

    expect(body.get('roleTitle')).toBe('QA frontend developer')

    expect(body.get('developersNeeded')).toBe('2')
    expect(body.get('deadline')).toBe('2027-01-30')

    expect(body.get('jd')).toMatchObject({
      name: 'job-description.pdf',
      type: 'application/pdf',
    })

    expect(screen.getByText('Jan 30, 2027')).toBeInTheDocument()
  })

  it('creates a hiring request without an optional deadline', async () => {
    const { browser, form, router } = await renderForm()

    const post = mockCreatedRequest(null)

    await fillValidForm(browser, form)

    await browser.click(
      form.getByRole('button', {
        name: 'Create hiring request',
      }),
    )

    expect(
      await screen.findByRole('heading', {
        name: 'QA frontend developer',
      }),
    ).toBeInTheDocument()

    expect(router.state.location.pathname).toBe('/hiring-requests/6')

    const body = post.mock.calls[0]?.[1]

    if (!(body instanceof FormData)) {
      throw new Error('Expected a multipart form body.')
    }

    expect(body.has('deadline')).toBe(false)

    expect(screen.getByText('No deadline')).toBeInTheDocument()
  })

  it('displays backend validation errors under the matching field', async () => {
    vi.spyOn(api, 'post').mockRejectedValueOnce(
      new ApiError(400, 'Validation failed.', [
        {
          field: 'roleTitle',
          message: 'Enter a valid role title.',
        },
      ]),
    )

    const { browser, form, router } = await renderForm()

    await fillValidForm(browser, form)

    await browser.click(
      form.getByRole('button', {
        name: 'Create hiring request',
      }),
    )

    expect(await form.findByText('Enter a valid role title.')).toBeInTheDocument()

    expect(form.getByText('Check the fields marked in red.')).toBeInTheDocument()

    expect(form.getByLabelText('Role title *')).toHaveAttribute('aria-invalid', 'true')

    expect(router.state.location.pathname).toBe('/hiring-requests/new')

    expect(form.getByLabelText('Role title *')).toHaveValue('QA frontend developer')
  })

  it('shows a safe server error and preserves the form', async () => {
    vi.spyOn(api, 'post').mockRejectedValueOnce(
      new ApiError(500, 'Something went wrong on our side. Try again in a moment.'),
    )

    const { browser, form, router } = await renderForm()

    await fillValidForm(browser, form)

    await browser.click(
      form.getByRole('button', {
        name: 'Create hiring request',
      }),
    )

    expect(
      await form.findByText('Something went wrong on our side. Try again in a moment.'),
    ).toBeInTheDocument()

    expect(form.queryByText('Internal database error.')).not.toBeInTheDocument()

    expect(router.state.location.pathname).toBe('/hiring-requests/new')

    expect(form.getByLabelText('Role title *')).toHaveValue('QA frontend developer')

    expect(form.getByText('job-description.pdf')).toBeInTheDocument()

    expect(
      form.getByRole('button', {
        name: 'Create hiring request',
      }),
    ).toBeEnabled()
  })

  it('shows an error when companies cannot load and allows retrying', async () => {
    const browser = userEvent.setup()

    server.use(
      http.get('*/api/companies', () =>
        HttpResponse.json({ error: 'Could not load companies.' }, { status: 500 }),
      ),
    )

    renderApp('/hiring-requests/new', 9)

    const dialog = await screen.findByRole('region', {
      name: 'Create hiring request',
    })

    const form = within(dialog)

    expect(
      await form.findByText('Something went wrong on our side. Try again in a moment.'),
    ).toBeInTheDocument()

    expect(
      form.getByRole('button', {
        name: 'Create hiring request',
      }),
    ).toBeDisabled()

    server.resetHandlers()

    await browser.click(form.getByRole('button', { name: 'Try again' }))

    expect(
      await form.findByRole('option', {
        name: 'Phoenician Pay',
      }),
    ).toBeInTheDocument()

    expect(
      form.getByRole('button', {
        name: 'Create hiring request',
      }),
    ).toBeDisabled()
  })

  it('prevents creation when no partner companies exist', async () => {
    server.use(http.get('*/api/companies', () => HttpResponse.json({ data: [] })))

    renderApp('/hiring-requests/new', 9)

    const dialog = await screen.findByRole('region', {
      name: 'Create hiring request',
    })

    const form = within(dialog)

    expect(
      await form.findByText('Add a partner company before creating a hiring request.'),
    ).toBeInTheDocument()

    expect(form.getByLabelText('Company *')).toBeDisabled()

    expect(
      form.getByRole('button', {
        name: 'Create hiring request',
      }),
    ).toBeDisabled()
  })

  it('returns to hiring requests when the form is cancelled', async () => {
    const { browser, form, router } = await renderForm()

    const post = vi.spyOn(api, 'post')

    await browser.click(
      form.getByRole('button', {
        name: 'Cancel',
      }),
    )

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/hiring-requests')
    })

    expect(
      screen.queryByRole('region', {
        name: 'Create hiring request',
      }),
    ).not.toBeInTheDocument()

    expect(post).not.toHaveBeenCalled()
  })
})

describe('Pasted JD', () => {
  it('switches to pasted text and validates its length', async () => {
    const { browser, form } = await renderForm()
    await browser.click(form.getByRole('radio', { name: 'Paste the text' }))
    expect(form.queryByLabelText('Job description (PDF) *')).not.toBeInTheDocument()
    await browser.type(form.getByLabelText('Job description text *'), 'a'.repeat(30))
    expect(
      await form.findByText('Enter at least 50 characters for the job description.'),
    ).toBeInTheDocument()
    expect(form.getByText('30 / 20,000 characters')).toBeInTheDocument()
    expect(form.getByRole('button', { name: 'Create hiring request' })).toBeDisabled()
  })

  it('creates a text JD without sending the previously selected PDF', async () => {
    const { browser, form, router } = await renderForm()
    await fillValidForm(browser, form)
    await browser.click(form.getByRole('radio', { name: 'Paste the text' }))
    const jd = 'React, TypeScript and PostgreSQL developer with experience building REST APIs.'
    await browser.type(form.getByLabelText('Job description text *'), jd)
    const post = vi.spyOn(api, 'post')
    const submit = form.getByRole('button', { name: 'Create hiring request' })
    await waitFor(() => expect(submit).toBeEnabled())
    await browser.click(submit)
    expect(await screen.findByText(jd)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/hiring-requests/6')
    const body = post.mock.calls[0]?.[1]
    if (!(body instanceof FormData)) throw new Error('Expected FormData')
    expect(body.get('jdText')).toBe(jd)
    expect(body.has('jd')).toBe(false)
  })
})

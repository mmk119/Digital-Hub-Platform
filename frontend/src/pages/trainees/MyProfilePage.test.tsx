import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { expect, it, vi } from 'vitest'
import { api } from '../../api/client'
import { AuthContext } from '../../auth/AuthContext'
import { server } from '../../mocks/server'
import MyProfilePage from './MyProfilePage'

const user = {
  userId: 12,
  fullName: 'Demo Trainee',
  email: 'demo@example.test',
  role: 'Trainee' as const,
  isLead: false,
}
const profile = {
  ...user,
  email: 'demo@example.test',
  phone: null,
  githubUrl: null,
  linkedinUrl: null,
  portfolioUrl: null,
  bio: null,
  skills: 'React',
  cvFileName: 'previous.pdf',
  warning: null,
}

function showProfile() {
  server.use(http.get('*/api/me/profile', () => HttpResponse.json({ data: profile })))
  render(
    <AuthContext.Provider value={{ user, signIn: vi.fn(), signOut: vi.fn() }}>
      {' '}
      <MyProfilePage />
    </AuthContext.Provider>,
  )
}

it('only sends editable fields when saving the profile', async () => {
  const browser = userEvent.setup()
  let submitted: unknown
  server.use(
    http.put('*/api/me/profile', async ({ request }) => {
      submitted = await request.json()
      return HttpResponse.json({ data: { ...profile, bio: 'Hello' } })
    }),
  )
  showProfile()
  await browser.type(await screen.findByLabelText('Bio'), 'Hello')
  await browser.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByText('Profile saved.')).toBeInTheDocument()
  expect(submitted).toEqual({
    phone: null,
    bio: 'Hello',
    skills: 'React',
    githubUrl: null,
    linkedinUrl: null,
    portfolioUrl: null,
  })
})

it('shows the saved CV and scan warning without clearing unsaved edits', async () => {
  const browser = userEvent.setup()
  const warning =
    "We couldn't read the text in this CV. Upload a PDF made from Word or Google Docs."
  const post = vi.spyOn(api, 'post').mockResolvedValueOnce({
    data: { cvFileName: 'saved.pdf', warning },
  })
  showProfile()
  expect(await screen.findByText('Your CV (PDF)')).toBeInTheDocument()
  // The random name the server gave the file is never shown
  expect(screen.queryByText('previous.pdf')).toBeNull()
  await browser.type(screen.getByLabelText('Bio'), 'Draft')
  const file = new File(['%PDF-1.4'], 'scan.pdf', { type: 'application/pdf' })
  await browser.upload(screen.getByLabelText('CV file'), file)
  await browser.click(screen.getByRole('button', { name: 'Replace CV' }))
  expect(await screen.findByText(warning)).toBeInTheDocument()
  const [url, body] = post.mock.calls[0]
  post.mockRestore()
  expect(url).toBe('/me/cv')
  expect(body).toBeInstanceOf(FormData)
  expect((body as FormData).get('cv')).toBe(file)
  expect(screen.getByText('CV saved.')).toBeInTheDocument()
  expect(screen.queryByText('saved.pdf')).toBeNull()
  expect(screen.getByLabelText('Bio')).toHaveValue('Draft')
})

it('edits skills and displays each skill once', async () => {
  const browser = userEvent.setup()
  showProfile()
  await browser.click(await screen.findByRole('button', { name: 'Edit skills' }))
  await browser.type(screen.getByRole('textbox', { name: 'Skills' }), ', Git, React')
  expect(screen.getAllByText('React')).toHaveLength(1)
  expect(screen.getByText('Git')).toBeInTheDocument()
  await browser.click(screen.getByRole('button', { name: 'Hide editor' }))
  expect(screen.queryByRole('textbox', { name: 'Skills' })).toBeNull()
})

it('stops bio and skills at the backend limits', async () => {
  showProfile()
  expect(await screen.findByLabelText('Bio')).toHaveAttribute('maxLength', '1000')
  expect(screen.getByRole('textbox', { name: 'Skills', hidden: true })).toHaveAttribute(
    'maxLength',
    '500',
  )
})

it('keeps the profile card full width up to its desktop limit', async () => {
  showProfile()
  const heading = await screen.findByRole('heading', { name: user.fullName })
  expect(heading.closest('section')).toHaveClass('w-full', 'max-w-2xl')
})

const saveButton = () => screen.getByRole('button', { name: 'Save changes' })

it('turns Save changes on for a real change only', async () => {
  const browser = userEvent.setup()
  showProfile()
  const linkedin = await screen.findByLabelText('LinkedIn link')
  expect(saveButton()).toBeDisabled()
  await browser.type(linkedin, 'https://www.linkedin.com/in/demo')
  await waitFor(() => expect(saveButton()).toBeEnabled())
  await browser.clear(linkedin)
  await waitFor(() => expect(saveButton()).toBeDisabled())
})

it('shows each link rule under its field', async () => {
  const browser = userEvent.setup()
  showProfile()
  await browser.type(await screen.findByLabelText('LinkedIn link'), 'https://example.com')
  expect(await screen.findByText('Enter a LinkedIn profile URL.')).toBeInTheDocument()
  await browser.type(screen.getByLabelText('Portfolio link'), 'http://example.com')
  expect(await screen.findByText('Enter a link that starts with https://.')).toBeInTheDocument()
  expect(saveButton()).toBeDisabled()
})

it('puts a 400 from the API under its field', async () => {
  const browser = userEvent.setup()
  server.use(
    http.put('*/api/me/profile', () =>
      HttpResponse.json(
        {
          error: 'Validation failed.',
          details: [{ field: 'portfolioUrl', message: 'Rejected by the API.' }],
        },
        { status: 400 },
      ),
    ),
  )
  showProfile()
  const portfolio = await screen.findByLabelText('Portfolio link')
  await browser.type(portfolio, 'https://example.com')
  await browser.click(saveButton())
  expect(await screen.findByText('Rejected by the API.')).toBeInTheDocument()
  expect(portfolio).toHaveAccessibleDescription('Rejected by the API.')
})

it('keeps saved links after a reload, with the button off again', async () => {
  const browser = userEvent.setup()
  const view = () =>
    render(
      <AuthContext.Provider value={{ user, signIn: vi.fn(), signOut: vi.fn() }}>
        <MyProfilePage />
      </AuthContext.Provider>,
    )
  const first = view()
  await browser.type(await screen.findByLabelText('LinkedIn link'), 'https://linkedin.com/in/demo')
  await browser.type(screen.getByLabelText('Portfolio link'), 'https://demo.example.com')
  await browser.click(saveButton())
  expect(await screen.findByText('Profile saved.')).toBeInTheDocument()
  expect(saveButton()).toBeDisabled()
  first.unmount()
  view()
  expect(await screen.findByLabelText('LinkedIn link')).toHaveValue('https://linkedin.com/in/demo')
  expect(screen.getByLabelText('Portfolio link')).toHaveValue('https://demo.example.com')
})

it('links a Skills error to the Skills box, next to its help line', async () => {
  const browser = userEvent.setup()
  server.use(
    http.put('*/api/me/profile', () =>
      HttpResponse.json(
        {
          error: 'Validation failed.',
          details: [{ field: 'skills', message: 'Use 500 characters or fewer.' }],
        },
        { status: 400 },
      ),
    ),
  )
  showProfile()
  await browser.click(await screen.findByRole('button', { name: 'Edit skills' }))
  const skills = screen.getByRole('textbox', { name: 'Skills' })
  expect(skills).toHaveAccessibleDescription('Separate skills with commas.')
  await browser.type(skills, ', Git')
  await browser.click(saveButton())
  await waitFor(() =>
    expect(skills).toHaveAccessibleDescription(
      'Separate skills with commas. Use 500 characters or fewer.',
    ),
  )
})

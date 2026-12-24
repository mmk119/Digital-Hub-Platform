import { http, HttpResponse } from 'msw'
import type { MyProfile, ProfileFields } from '../pages/trainees/myProfileTypes'

const seedProfile: MyProfile = {
  userId: 12,
  fullName: 'Jeneen Abou Laila',
  email: 'jeneen.aboulaila@digitalhub.test',
  phone: null,
  githubUrl: 'https://github.com/jeneen-aboulaila',
  linkedinUrl: null,
  portfolioUrl: null,
  bio: 'I build web applications with TypeScript.',
  skills: 'React, Node.js, Express, PostgreSQL, Git, Figma',
  cvFileName: 'Jeneen-Abou-Laila-CV.pdf',
  warning: null,
}

let profile = { ...seedProfile }

// The saved links, so the staff profile mock shows what the trainee saved
export function mockProfileLinks() {
  const { userId, githubUrl, linkedinUrl, portfolioUrl } = profile
  return { userId, links: { githubUrl, linkedinUrl, portfolioUrl } }
}

export function resetMockMyProfile(): void {
  profile = { ...seedProfile }
  currentPdf = null
}

// One small sample PDF for the mock preview.
const sample =
  'JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA2MTIgNzkyXSAvUmVzb3VyY2VzIDw8IC9Gb250IDw8IC9GMSA0IDAgUiA+PiA+PiAvQ29udGVudHMgNSAwIFIgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhID4+CmVuZG9iago1IDAgb2JqCjw8IC9MZW5ndGggMTMyID4+CnN0cmVhbQpCVCAvRjEgMjAgVGYgNDggNzIwIFRkIChKZW5lZW4gQWJvdSBMYWlsYSAtIFNhbXBsZSBDVikgVGogMCAtMzYgVGQgL0YxIDEyIFRmIChSZWFjdCwgTm9kZS5qcywgRXhwcmVzcywgUG9zdGdyZVNRTCwgR2l0LCBGaWdtYSkgVGogRVQKZW5kc3RyZWFtCmVuZG9iagp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMDkgMDAwMDAgbiAKMDAwMDAwMDA1OCAwMDAwMCBuIAowMDAwMDAwMTE1IDAwMDAwIG4gCjAwMDAwMDAyNDEgMDAwMDAgbiAKMDAwMDAwMDMxMSAwMDAwMCBuIAp0cmFpbGVyCjw8IC9TaXplIDYgL1Jvb3QgMSAwIFIgPj4Kc3RhcnR4cmVmCjQ5NAolJUVPRgo='
let currentPdf: Blob | null = null

export const myProfileHandlers = [
  http.get('*/api/trainees/12/cv', async () => {
    const bytes = currentPdf
      ? await currentPdf.arrayBuffer()
      : Uint8Array.from(atob(sample), (char) => char.charCodeAt(0)).buffer
    return HttpResponse.arrayBuffer(bytes, {
      headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store' },
    })
  }),
  http.get('*/api/me/profile', () => HttpResponse.json({ data: profile })),
  http.put('*/api/me/profile', async ({ request }) => {
    const { phone, githubUrl, linkedinUrl, portfolioUrl, bio, skills } =
      (await request.json()) as ProfileFields
    profile = { ...profile, phone, githubUrl, linkedinUrl, portfolioUrl, bio, skills }
    return HttpResponse.json({ data: profile })
  }),
  http.post('*/api/me/cv', async ({ request }) => {
    const file = (await request.formData()).get('cv')
    if (!file || typeof file === 'string' || file.type !== 'application/pdf') {
      return HttpResponse.json({ error: 'Upload a PDF file.' }, { status: 400 })
    }
    if (file.size > 5 * 1024 * 1024) {
      return HttpResponse.json({ error: 'The file is bigger than 5 MB.' }, { status: 413 })
    }
    // Simulate a scan with the shared no-text PDF fixture.
    const warning =
      file.name === 'no-text.pdf'
        ? "We couldn't read the text in this CV. Upload a PDF made from Word or Google Docs."
        : null
    currentPdf = file
    const data = { cvFileName: file.name, warning }
    profile = { ...profile, ...data }
    return HttpResponse.json({ data })
  }),
]

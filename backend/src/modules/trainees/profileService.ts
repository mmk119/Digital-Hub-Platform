// Trainees module: Applies profile and CV access rules.
import { basename } from 'node:path'
import type { PoolClient } from 'pg'
import { parseInput } from '../../common/schemas'
import { withTransaction } from '../../db/transaction'
import { HttpError } from '../../errors/HttpError'
import type { AuthUser } from '../../middleware/auth'
import { readPdfText } from '../../utils/pdfText'
import { deleteStoredFile, requirePdf, savePdf } from '../../utils/upload'
import { type CvScope, profileRepository as repo } from './profileRepository'
import { profileSchema } from './profileSchema'

const warning = "We couldn't read the text in this CV. Upload a PDF made from Word or Google Docs."

async function get(id: number, client?: PoolClient) {
  const profile = await repo.get(id, client)
  if (!profile) throw new HttpError(404, 'Trainee not found.')
  const { unreadable, ...data } = profile
  return { ...data, warning: unreadable ? warning : null }
}

// Who may reach a trainee's CV. Anyone else gets 404, the same as a trainee who doesn't exist.
function cvScope(user: AuthUser, id: number): CvScope {
  switch (user.role) {
    case 'Director':
    case 'Admin':
      return { trainerId: null, sentOnly: false }
    // Only trainees of a cohort the trainer teaches
    case 'Trainer':
      return { trainerId: user.id, sentOnly: false }
    // Only trainees already sent to a company, like the matched and working columns of the board
    case 'EmploymentOfficer':
      return { trainerId: null, sentOnly: true }
    case 'Trainee':
      if (user.id === id) return { trainerId: null, sentOnly: false }
  }
  throw new HttpError(404, 'CV not found.')
}

async function remove(path: string | null) {
  if (!path || !/^cvs\/[^/\\]+\.pdf$/i.test(path)) return
  await deleteStoredFile(path).catch(() => console.error('Could not remove an obsolete CV.'))
}

export const profileService = {
  get,

  async update(id: number, body: unknown) {
    const input = parseInput(profileSchema, body)
    return withTransaction(async (client) => {
      await repo.update(client, id, input)
      return get(id, client)
    })
  },

  async upload(user: AuthUser, id: number, file?: Express.Multer.File) {
    const scope = cvScope(user, id)
    const pdf = requirePdf(file)
    if (!(await repo.findCvPath(id, scope))) throw new HttpError(404, 'Trainee not found.')
    const text = await readPdfText(pdf.buffer)
    const path = await savePdf(pdf, 'cvs')
    let previous: string | null
    try {
      previous = await withTransaction(async (client) => {
        const current = await repo.findCvPath(id, scope, client)
        if (!current) throw new HttpError(404, 'Trainee not found.')
        await repo.replace(client, id, path, text)
        return current.path
      })
    } catch (error) {
      await remove(path)
      throw error
    }
    // Only delete the previous CV after the new one is committed.
    await remove(previous)
    return { cvFileName: basename(path), warning: text ? null : warning }
  },

  async download(user: AuthUser, id: number) {
    const row = await repo.findCvPath(id, cvScope(user, id))
    if (!row?.path || !/^cvs\/[^/\\]+\.pdf$/i.test(row.path))
      throw new HttpError(404, 'CV not found.')
    return row.path
  },
}

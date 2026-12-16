// PDF uploads for CVs (SCRUM-40) and JDs (SCRUM-33).
// Use pdfUpload('cv') on the route, then requirePdf(req.file) and savePdf(file, 'cvs') in the service.

import { randomUUID } from 'node:crypto'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { RequestHandler, Response } from 'express'
import multer from 'multer'
import { env } from '../config/env'
import { HttpError } from '../errors/HttpError'

export const MAX_UPLOAD_MB = 5
const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024

export type UploadFolder = 'cvs' | 'jds'

const uploadRoot = path.resolve(env.uploadDir)

// Keeps the file in memory, so we can check it before anything is saved
export function pdfUpload(field: string): RequestHandler {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    fileFilter: (_req, file, done) => {
      if (file.mimetype !== 'application/pdf') {
        done(new HttpError(400, 'Upload a PDF file.'))
        return
      }

      done(null, true)
    },
  }).single(field)
}

// A real PDF starts with %PDF-, whatever its name or mimetype says
export function isPdf(buffer: Buffer): boolean {
  return buffer.subarray(0, 5).toString('latin1') === '%PDF-'
}

// The file the route received, checked: 400 when it is missing or not a real PDF
export function requirePdf(file: Express.Multer.File | undefined): Express.Multer.File {
  if (!file || !isPdf(file.buffer)) {
    throw new HttpError(400, 'Upload a PDF file.')
  }

  return file
}

// Saves the file under a random name and returns the path to store in the database, ex: cvs/1f0c...pdf
export async function savePdf(file: Express.Multer.File, folder: UploadFolder): Promise<string> {
  const fileName = `${randomUUID()}.pdf`
  const directory = path.join(uploadRoot, folder)

  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, fileName), file.buffer, { flag: 'wx' })

  return `${folder}/${fileName}`
}

// The full path on disk, and never outside the uploads folder
export function resolveStoredFile(storedPath: string): string {
  const fullPath = path.resolve(uploadRoot, storedPath)

  if (!fullPath.startsWith(uploadRoot + path.sep)) {
    throw new HttpError(400, 'Invalid file path.')
  }

  return fullPath
}

// Removes an old file, ex: when a trainee replaces their CV
export async function deleteStoredFile(storedPath: string | null): Promise<void> {
  if (!storedPath) {
    return
  }

  await rm(resolveStoredFile(storedPath), { force: true })
}

// Sends a stored PDF to the browser (check who is allowed before calling this)
export async function sendStoredPdf(
  res: Response,
  storedPath: string,
  downloadName: string,
): Promise<void> {
  const safeName = downloadName.replace(/[^\w. -]/g, '_')

  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`)
  res.setHeader('Cache-Control', 'private, no-store')

  await new Promise<void>((resolve, reject) => {
    res.sendFile(resolveStoredFile(storedPath), { dotfiles: 'deny' }, (error) => {
      if (error) {
        reject(new HttpError(404, 'File not found.'))
        return
      }

      resolve()
    })
  })
}

import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { after, before, test } from 'node:test'
import express from 'express'
import { HttpError } from '../src/errors/HttpError'
import { errorHandler } from '../src/middleware/errorHandler'
import {
  deleteStoredFile,
  isPdf,
  pdfUpload,
  requirePdf,
  resolveStoredFile,
  savePdf,
} from '../src/utils/upload'
import { listen } from './helpers'

const fixture = path.join(__dirname, 'fixtures', 'sample-cv.pdf')
let baseUrl: string
let close: () => Promise<void>
const saved: string[] = []

// A route that uses the helpers the way the CV and JD stories will
before(async () => {
  const app = express()
  app.post('/test/cv', pdfUpload('cv'), async (req, res) => {
    const file = requirePdf(req.file)
    const storedPath = await savePdf(file, 'cvs')
    saved.push(storedPath)
    res.status(201).json({ storedPath })
  })
  app.use(errorHandler)
  ;({ baseUrl, close } = await listen(app))
})

after(async () => {
  await Promise.all(saved.map((storedPath) => deleteStoredFile(storedPath)))
  await close()
})

function form(content: Buffer, type: string, name: string, field = 'cv'): FormData {
  const body = new FormData()
  body.append(field, new Blob([new Uint8Array(content)], { type }), name)
  return body
}

test('isPdf checks the real file header, not the name', async () => {
  assert.equal(isPdf(await readFile(fixture)), true)
  assert.equal(isPdf(Buffer.from('hello, I am a text file')), false)
})

test('requirePdf refuses a missing file', () => {
  assert.throws(
    () => requirePdf(undefined),
    (error) => error instanceof HttpError && error.status === 400,
  )
})

test('resolveStoredFile never leaves the uploads folder', () => {
  assert.throws(
    () => resolveStoredFile('../.env'),
    (error) => error instanceof HttpError,
  )
  assert.ok(resolveStoredFile('cvs/abc.pdf').endsWith(path.join('uploads', 'cvs', 'abc.pdf')))
})

test('A real PDF is saved under a random name', async () => {
  const response = await fetch(`${baseUrl}/test/cv`, {
    method: 'POST',
    body: form(await readFile(fixture), 'application/pdf', 'my-cv.pdf'),
  })
  const body = await response.json()

  assert.equal(response.status, 201)
  assert.match(body.storedPath, /^cvs\/[0-9a-f-]{36}\.pdf$/)
  assert.ok((await stat(resolveStoredFile(body.storedPath))).size > 0)
})

test('A file that is not a PDF gives 400', async () => {
  const response = await fetch(`${baseUrl}/test/cv`, {
    method: 'POST',
    body: form(Buffer.from('not a pdf'), 'application/msword', 'cv.doc'),
  })
  assert.equal(response.status, 400)
  assert.deepEqual(await response.json(), { error: 'Upload a PDF file.' })
})

test('A text file renamed to .pdf still gives 400', async () => {
  const response = await fetch(`${baseUrl}/test/cv`, {
    method: 'POST',
    body: form(Buffer.from('not a pdf'), 'application/pdf', 'fake.pdf'),
  })
  assert.equal(response.status, 400)
  await response.text()
})

test('A file over 5 MB gives 413', async () => {
  const big = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(6 * 1024 * 1024)])
  const response = await fetch(`${baseUrl}/test/cv`, {
    method: 'POST',
    body: form(big, 'application/pdf', 'big.pdf'),
  })
  assert.equal(response.status, 413)
  assert.deepEqual(await response.json(), { error: 'The file is bigger than 5 MB.' })
})

test('The wrong form field gives 400', async () => {
  const response = await fetch(`${baseUrl}/test/cv`, {
    method: 'POST',
    body: form(await readFile(fixture), 'application/pdf', 'cv.pdf', 'file'),
  })
  assert.equal(response.status, 400)
  await response.text()
})

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { test } from 'node:test'
import { cleanPdfText, readPdfText } from '../src/utils/pdfText'

const fixtures = path.join(__dirname, 'fixtures')

test('readPdfText reads the text of a CV', async () => {
  const text = await readPdfText(await readFile(path.join(fixtures, 'sample-cv.pdf')))
  assert.match(text, /React, Node\.js, Express, PostgreSQL/)
  assert.doesNotMatch(text, /-- 1 of 1 --/)
})

test('A PDF with no text gives an empty string', async () => {
  assert.equal(await readPdfText(await readFile(path.join(fixtures, 'no-text.pdf'))), '')
})

test('A broken file gives an empty string instead of crashing', async () => {
  assert.equal(await readPdfText(Buffer.from('%PDF-1.4 this is not really a pdf')), '')
})

test('cleanPdfText removes extra spaces and empty lines', () => {
  assert.equal(
    cleanPdfText('  Skills:   React  \n\n\n\n Node.js \u0000'),
    'Skills: React\n\nNode.js',
  )
})

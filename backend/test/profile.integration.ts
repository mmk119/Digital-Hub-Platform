// Trainees module: Tests profile updates and private CV uploads.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { access, readFile } from 'node:fs/promises'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { deleteStoredFile, resolveStoredFile } from '../src/utils/upload'
import { listen } from './helpers'

let baseUrl: string
let close: () => Promise<void>
let id: number
const email = `scrum40-${randomUUID()}@example.test`

before(async () => {
  const server = await listen(app)
  baseUrl = server.baseUrl + '/api'
  close = server.close
  const created = await pool.query(
    `INSERT INTO Users (FullName, Email, PasswordHash, Role)
     VALUES ('CV Test', $1, 'disabled', 'Trainee') RETURNING UserID AS id`,
    [email],
  )
  id = created.rows[0].id
  await pool.query('INSERT INTO TraineeProfiles (UserID) VALUES ($1)', [id])
})

after(async () => {
  try {
    if (close) await close()
    if (!id) return
    const removed = await pool.query(
      'DELETE FROM TraineeProfiles WHERE UserID = $1 RETURNING CvFilePath AS path',
      [id],
    )
    await pool.query('DELETE FROM Users WHERE UserID = $1 AND Email = $2', [id, email])
    await deleteStoredFile(removed.rows[0]?.path ?? null)
  } finally {
    await pool.end()
  }
})

function request(url: string, user = id, options: RequestInit = {}) {
  return fetch(baseUrl + url, {
    ...options,
    headers: { 'X-Dev-User-Id': String(user), ...options.headers },
  })
}

function upload(file: Blob, name: string, staff = false) {
  const body = new FormData()
  body.append('cv', file, name)
  return request(staff ? `/trainees/${id}/cv` : '/me/cv', staff ? 1 : id, { method: 'POST', body })
}

async function saved() {
  const result = await pool.query(
    'SELECT CvFilePath AS path, CvText AS text FROM TraineeProfiles WHERE UserID = $1',
    [id],
  )
  return result.rows[0]
}

test('A trainee can save and reload profile fields', async () => {
  const fields = {
    phone: '+961 1234567',
    githubUrl: 'https://github.com/demo',
    bio: 'Hi',
    skills: 'React',
  }
  const put = (body: object) =>
    request('/me/profile', id, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  assert.equal((await put({ ...fields, userId: 10 })).status, 400)
  const limits = { ...fields, bio: 'a'.repeat(1000), skills: 'b'.repeat(500) }
  assert.equal((await put(limits)).status, 200)
  assert.equal((await put({ ...fields, bio: limits.bio + 'a' })).status, 400)
  assert.equal((await put({ ...fields, skills: limits.skills + 'b' })).status, 400)
  assert.equal((await put(fields)).status, 200)
  const response = await request('/me/profile')
  const { data } = JSON.parse(await response.text())
  for (const [key, value] of Object.entries(fields)) assert.equal(data[key], value)
  assert.equal((await request('/me/profile', 1)).status, 403)
})

test('Reject a DOCX, a disguised file and a 6 MB upload', async () => {
  const doc = new Blob(['PK'], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
  for (const file of [doc, new Blob(['PK'], { type: 'application/pdf' })]) {
    const response = await upload(file, file === doc ? 'cv.docx' : 'cv.pdf')
    assert.equal(response.status, 400)
    assert.equal(JSON.parse(await response.text()).error, 'Upload a PDF file.')
  }
  const big = new Blob(['%PDF-', new Uint8Array(6 * 1024 * 1024)], { type: 'application/pdf' })
  const response = await upload(big, 'big.pdf')
  assert.equal(response.status, 413)
  assert.equal(JSON.parse(await response.text()).error, 'The file is bigger than 5 MB.')
})

test('Extract text, stream privately and replace with a scan', async () => {
  const fixture = async (name: string) =>
    new Blob([new Uint8Array(await readFile(path.join(__dirname, 'fixtures', name)))], {
      type: 'application/pdf',
    })
  const file = await fixture('sample-cv.pdf')
  const uploaded = await upload(file, 'resume.pdf')
  assert.equal(uploaded.status, 200)
  const first = await saved()
  assert.match(first.text, /React, Node\.js, Express, PostgreSQL/)
  assert.match(first.path, /^cvs\/[a-f0-9-]{36}\.pdf$/)
  const url = `/trainees/${id}/cv`
  for (const user of [id, 1]) {
    const response = await request(url, user)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('cache-control') ?? '', /no-store/)
    assert.deepEqual(await response.arrayBuffer(), await file.arrayBuffer())
  }
  assert.equal((await request(url, 10)).status, 404)
  assert.equal((await request(url, 3)).status, 404)
  assert.equal((await request(url, 10, { method: 'POST' })).status, 403)
  const scan = await upload(await fixture('no-text.pdf'), 'scan.pdf', true)
  assert.equal(scan.status, 200)
  assert.equal(
    JSON.parse(await scan.text()).data.warning,
    "We couldn't read the text in this CV. Upload a PDF made from Word or Google Docs.",
  )
  const second = await saved()
  assert.equal(second.text, '')
  assert.notEqual(second.path, first.path)
  await assert.rejects(access(resolveStoredFile(first.path)), { code: 'ENOENT' })
  await access(resolveStoredFile(second.path))
})

test('LinkedIn and portfolio links are saved, shown to staff and cleared', async () => {
  const fields = {
    phone: '+961 1234567',
    githubUrl: 'https://github.com/demo',
    bio: 'Hi',
    skills: 'React',
  }
  const links = {
    linkedinUrl: 'https://www.linkedin.com/in/demo',
    portfolioUrl: 'https://demo.example.com',
  }
  const put = (body: object) =>
    request('/me/profile', id, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  const read = async (url: string, user = id) =>
    JSON.parse(await (await request(url, user)).text()).data

  assert.equal((await put({ ...fields, ...links })).status, 200)
  for (const data of [await read('/me/profile'), await read(`/trainees/${id}`, 1)]) {
    for (const [key, value] of Object.entries({ ...fields, ...links })) {
      assert.equal(data[key], value)
    }
  }
  assert.equal((await put({ ...fields, linkedinUrl: '', portfolioUrl: '' })).status, 200)
  const cleared = await read('/me/profile')
  assert.equal(cleared.linkedinUrl, null)
  assert.equal(cleared.portfolioUrl, null)
})

import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { access, readFile, unlink } from 'node:fs/promises'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { deleteStoredFile, resolveStoredFile } from '../src/utils/upload'
import { listen } from './helpers'

let baseUrl: string
let close: () => Promise<void>
let pdf: Blob

const director = 1
const admin = 2
const lead = 3
const trainer = 4
const officer = 9
const trainee = 12

const prefix = `Hiring Test ${randomUUID()}`
let sequence = 0

const validBody = {
  companyId: '3',
  developersNeeded: '2',
  deadline: '2026-12-30',
}

before(async () => {
  const server = await listen(app)
  baseUrl = server.baseUrl + '/api'
  close = server.close

  pdf = new Blob(
    [new Uint8Array(await readFile(path.join(__dirname, 'fixtures', 'sample-cv.pdf')))],
    { type: 'application/pdf' },
  )
})

after(async () => {
  try {
    if (close) await close()

    const removed = await pool.query(
      `DELETE FROM HiringRequests
       WHERE RoleTitle LIKE $1
       RETURNING JdFilePath AS path`,
      [`${prefix}%`],
    )

    for (const row of removed.rows) {
      await deleteStoredFile(row.path)
    }
  } finally {
    await pool.end()
  }
})

function request(url: string, user?: number, options: RequestInit = {}) {
  return fetch(baseUrl + url, {
    ...options,
    headers: {
      ...(user === undefined ? {} : { 'X-Dev-User-Id': String(user) }),
      ...options.headers,
    },
  })
}

function upload(
  fields: Record<string, string> = {},
  file: Blob | null = pdf,
  user = officer,
  fileField = 'jd',
) {
  const body = new FormData()

  const values = {
    ...validBody,
    roleTitle: `${prefix} ${++sequence}`,
    ...fields,
  }

  for (const [key, value] of Object.entries(values)) {
    body.append(key, value)
  }

  if (file) {
    body.append(fileField, file, 'job-description.pdf')
  }

  return request('/hiring-requests', user, {
    method: 'POST',
    body,
  })
}

function changeStatus(id: number, status: string, user = officer) {
  return request(`/hiring-requests/${id}/status`, user, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
}

async function expectStatus(response: Response, status: number) {
  const body = await response.text()
  assert.equal(response.status, status, body)
}

async function createRequest(user = officer): Promise<number> {
  const response = await upload({}, pdf, user)
  const body = await response.json()

  assert.equal(response.status, 201, JSON.stringify(body))
  assert.ok(body.data.hiringRequestId > 0)

  return body.data.hiringRequestId
}

async function saved(id: number) {
  const result = await pool.query(
    `SELECT HiringRequestID AS "hiringRequestId",
            CompanyID AS "companyId",
            RoleTitle AS "roleTitle",
            DevelopersNeeded AS "developersNeeded",
            Deadline AS "deadline",
            JdFilePath AS "path",
            JdText AS "text",
            Status AS "status",
            CreatedBy AS "createdBy"
     FROM HiringRequests
     WHERE HiringRequestID = $1`,
    [id],
  )

  assert.ok(result.rows[0])
  return result.rows[0]
}

// Prepare a status on a test-owned request without running the AI workflow.
async function prepareStatus(id: number, status: 'Matching' | 'Sent') {
  const result = await pool.query(
    `UPDATE HiringRequests
     SET Status = $1
     WHERE HiringRequestID = $2 AND RoleTitle LIKE $3`,
    [status, id, `${prefix}%`],
  )

  assert.equal(result.rowCount, 1)
}

async function countTestRequests(): Promise<number> {
  const result = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM HiringRequests
     WHERE RoleTitle LIKE $1`,
    [`${prefix}%`],
  )

  return result.rows[0].count
}

// Authentication and authorization.

test('Hiring request endpoints require authentication', async () => {
  for (const url of ['/hiring-requests', '/hiring-requests/1', '/hiring-requests/1/jd']) {
    await expectStatus(await request(url), 401)
  }

  await expectStatus(
    await request('/hiring-requests', undefined, {
      method: 'POST',
    }),
    401,
  )

  await expectStatus(
    await request('/hiring-requests/1/status', undefined, {
      method: 'PATCH',
    }),
    401,
  )
})

test('Director, employment officer and lead trainer can read hiring requests', async () => {
  for (const user of [director, officer, lead]) {
    await expectStatus(await request('/hiring-requests', user), 200)
    await expectStatus(await request('/hiring-requests/1', user), 200)
  }
})

test('Admin, regular trainer and trainee cannot read hiring requests', async () => {
  for (const user of [admin, trainer, trainee]) {
    await expectStatus(await request('/hiring-requests', user), 403)
    await expectStatus(await request('/hiring-requests/1', user), 403)
  }
})

test('Only director and employment officer can create hiring requests', async () => {
  const previousCount = await countTestRequests()

  for (const user of [admin, lead, trainer, trainee]) {
    await expectStatus(await upload({}, pdf, user), 403)
  }

  assert.equal(await countTestRequests(), previousCount)

  const id = await createRequest(director)
  assert.equal((await saved(id)).createdBy, director)
})

test('Other roles cannot change a hiring request status', async () => {
  const id = await createRequest()

  for (const user of [admin, lead, trainer, trainee]) {
    await expectStatus(await changeStatus(id, 'Cancelled', user), 403)
  }

  assert.equal((await saved(id)).status, 'Open')
})

// Hiring request list and detail.

test('Lists hiring requests with company names and match counts', async () => {
  const response = await request('/hiring-requests', officer)
  const body = await response.json()

  assert.equal(response.status, 200)
  assert.ok(Array.isArray(body.data))
  assert.ok(body.data.length >= 6)

  const expected = [
    { id: 1, company: 'Cedar Code Studio', sent: 3, accepted: 2 },
    { id: 2, company: 'Phoenician Pay', sent: 4, accepted: 2 },
    { id: 3, company: 'Olive Cloud', sent: 3, accepted: 1 },
    { id: 4, company: 'Tyre Tech Labs', sent: 4, accepted: 0 },
    { id: 5, company: 'NextStep EdTech', sent: 0, accepted: 0 },
    { id: 6, company: 'Byblos Digital Agency', sent: 0, accepted: 0 },
  ]

  for (const item of expected) {
    const row = body.data.find(
      (row: { hiringRequestId: number }) => row.hiringRequestId === item.id,
    )

    assert.ok(row)
    assert.equal(row.companyName, item.company)
    assert.equal(row.sentCount, item.sent)
    assert.equal(row.acceptedCount, item.accepted)
    assert.equal('jdFilePath' in row, false)
    assert.equal('jdText' in row, false)
  }
})

test('Filters hiring requests by status', async () => {
  const response = await request('/hiring-requests?status=Matching', officer)
  const body = await response.json()

  assert.equal(response.status, 200)
  assert.ok(body.data.length > 0)

  for (const row of body.data) {
    assert.equal(row.status, 'Matching')
  }
})

test('Filters hiring requests by company', async () => {
  const response = await request('/hiring-requests?companyId=3', officer)
  const body = await response.json()

  assert.equal(response.status, 200)
  assert.ok(body.data.length > 0)

  for (const row of body.data) {
    assert.equal(row.companyId, 3)
    assert.equal(row.companyName, 'Phoenician Pay')
  }
})

test('Combines company and status filters', async () => {
  const response = await request('/hiring-requests?companyId=3&status=Closed', officer)
  const body = await response.json()

  assert.equal(response.status, 200)
  assert.ok(body.data.length > 0)

  for (const row of body.data) {
    assert.equal(row.companyId, 3)
    assert.equal(row.status, 'Closed')
  }
})

test('Returns an empty list when no hiring requests match', async () => {
  const response = await request('/hiring-requests?companyId=2147483647', officer)
  const body = await response.json()

  assert.equal(response.status, 200)
  assert.deepEqual(body.data, [])
})

test('Rejects invalid hiring request filters', async () => {
  for (const query of ['status=Pending', 'companyId=abc', 'companyId=0', 'sort=roleTitle']) {
    await expectStatus(await request(`/hiring-requests?${query}`, officer), 400)
  }
})

test('Returns hiring request details and match counts', async () => {
  const response = await request('/hiring-requests/2', officer)
  const body = await response.json()

  assert.equal(response.status, 200)
  assert.equal(body.data.hiringRequestId, 2)
  assert.equal(body.data.companyId, 3)
  assert.equal(body.data.companyName, 'Phoenician Pay')
  assert.equal(body.data.roleTitle, 'Junior backend developer')
  assert.equal(body.data.developersNeeded, 2)
  assert.equal(body.data.status, 'Closed')
  assert.equal(body.data.sentCount, 4)
  assert.equal(body.data.acceptedCount, 2)
  assert.equal('jdFilePath' in body.data, false)
})

test('Returns 404 for a missing hiring request', async () => {
  await expectStatus(await request('/hiring-requests/2147483647', officer), 404)
})

test('Rejects invalid hiring request IDs', async () => {
  for (const id of ['abc', '0', '-1', '2147483648']) {
    await expectStatus(await request(`/hiring-requests/${id}`, officer), 400)
  }
})

// Hiring request creation and JD upload.

test('Creates a hiring request for Phoenician Pay and extracts JD text', async () => {
  const response = await upload()
  const body = await response.json()

  assert.equal(response.status, 201, JSON.stringify(body))
  assert.equal(body.data.companyId, 3)
  assert.equal(body.data.developersNeeded, 2)
  assert.equal(body.data.status, 'Open')
  assert.equal(body.data.createdBy, officer)
  assert.equal('jdFilePath' in body.data, false)

  const row = await saved(body.data.hiringRequestId)

  assert.equal(row.companyId, 3)
  assert.equal(row.developersNeeded, 2)
  assert.equal(row.deadline, '2026-12-30')
  assert.equal(row.status, 'Open')
  assert.equal(row.createdBy, officer)
  assert.match(row.roleTitle, /^Hiring Test /)
  assert.match(row.path, /^jds\/[a-f0-9-]{36}\.pdf$/)
  assert.equal(body.data.jdUrl, '/api/hiring-requests/' + body.data.hiringRequestId + '/jd')
  assert.equal(body.data.jdText, null)
  assert.match(row.text, /React, Node\.js, Express, PostgreSQL/)

  await access(resolveStoredFile(row.path))

  const storedPdf = await readFile(resolveStoredFile(row.path))
  assert.deepEqual(storedPdf, Buffer.from(await pdf.arrayBuffer()))

  const detail = await request(`/hiring-requests/${body.data.hiringRequestId}`, officer)
  const detailBody = await detail.json()

  assert.equal(detail.status, 200)
  assert.equal(detailBody.data.sentCount, 0)
  assert.equal(detailBody.data.acceptedCount, 0)
})

test('Creates a hiring request without a deadline', async () => {
  const body = new FormData()

  body.append('companyId', '3')
  body.append('roleTitle', `${prefix} ${++sequence}`)
  body.append('developersNeeded', '1')
  body.append('jd', pdf, 'jd.pdf')

  const response = await request('/hiring-requests', officer, {
    method: 'POST',
    body,
  })

  const result = await response.json()

  assert.equal(response.status, 201)
  assert.equal((await saved(result.data.hiringRequestId)).deadline, null)
})

test('Rejects a request with neither PDF nor pasted JD', async () => {
  const previousCount = await countTestRequests()

  const response = await upload({}, null)
  const body = await response.json()
  assert.equal(response.status, 400)
  assert.ok(
    body.details.some(
      (detail: { field: string; message: string }) =>
        detail.field === 'jd' && detail.message === 'Upload the JD as a PDF or paste its text.',
    ),
  )

  assert.equal(await countTestRequests(), previousCount)
})

test('Rejects non-PDF uploads and disguised PDF files', async () => {
  const previousCount = await countTestRequests()

  const files = [
    new Blob(['Not a PDF'], { type: 'text/plain' }),
    new Blob(['PK'], { type: 'application/pdf' }),
  ]

  for (const file of files) {
    await expectStatus(await upload({}, file), 400)
  }

  assert.equal(await countTestRequests(), previousCount)
})

test('Rejects JD uploads larger than 5 MB', async () => {
  const previousCount = await countTestRequests()

  const big = new Blob(['%PDF-', new Uint8Array(6 * 1024 * 1024)], {
    type: 'application/pdf',
  })

  const response = await upload({}, big)
  const body = await response.json()

  assert.equal(response.status, 413)
  assert.equal(body.error, 'The file is bigger than 5 MB.')
  assert.equal(await countTestRequests(), previousCount)
})

test('Rejects an unexpected multipart file field', async () => {
  const previousCount = await countTestRequests()

  await expectStatus(await upload({}, pdf, officer, 'cv'), 400)

  assert.equal(await countTestRequests(), previousCount)
})

test('Rejects invalid hiring request body fields', async () => {
  const previousCount = await countTestRequests()

  const invalidBodies: Record<string, string>[] = [
    { developersNeeded: '0' },
    { developersNeeded: '-1' },
    { developersNeeded: '1.5' },
    { companyId: 'abc' },
    { roleTitle: '   ' },
    { deadline: '2026-02-30' },
    { status: 'Closed' },
    { createdBy: '1' },
    { jdFilePath: 'jds/fake.pdf' },
  ]

  for (const fields of invalidBodies) {
    await expectStatus(await upload(fields), 400)
  }

  assert.equal(await countTestRequests(), previousCount)
})

test('Rejects creation for a nonexistent company', async () => {
  const previousCount = await countTestRequests()

  await expectStatus(await upload({ companyId: '2147483647' }), 404)

  assert.equal(await countTestRequests(), previousCount)
})

// Hiring request status transitions.

test('Cancels an Open hiring request', async () => {
  const id = await createRequest()

  const response = await changeStatus(id, 'Cancelled')
  const body = await response.json()

  assert.equal(response.status, 200)
  assert.equal(body.data.status, 'Cancelled')
  assert.equal((await saved(id)).status, 'Cancelled')
})

test('Cancels a Matching hiring request', async () => {
  const id = await createRequest()
  await prepareStatus(id, 'Matching')

  await expectStatus(await changeStatus(id, 'Cancelled', director), 200)

  assert.equal((await saved(id)).status, 'Cancelled')
})

test('Closes a Sent hiring request', async () => {
  const id = await createRequest()
  await prepareStatus(id, 'Sent')

  await expectStatus(await changeStatus(id, 'Closed'), 200)

  assert.equal((await saved(id)).status, 'Closed')
})

test('Rejects cancellation of a Sent hiring request', async () => {
  const id = await createRequest()
  await prepareStatus(id, 'Sent')

  await expectStatus(await changeStatus(id, 'Cancelled'), 409)

  assert.equal((await saved(id)).status, 'Sent')
})

test('Rejects closing Open and Matching hiring requests', async () => {
  const id = await createRequest()

  await expectStatus(await changeStatus(id, 'Closed'), 409)
  assert.equal((await saved(id)).status, 'Open')

  await prepareStatus(id, 'Matching')

  await expectStatus(await changeStatus(id, 'Closed'), 409)
  assert.equal((await saved(id)).status, 'Matching')
})

test('Rejects changes to a Cancelled hiring request', async () => {
  const id = await createRequest()

  await expectStatus(await changeStatus(id, 'Cancelled'), 200)

  for (const status of ['Cancelled', 'Closed']) {
    await expectStatus(await changeStatus(id, status), 409)
  }

  assert.equal((await saved(id)).status, 'Cancelled')
})

test('Rejects changes to a Closed hiring request', async () => {
  const id = await createRequest()
  await prepareStatus(id, 'Sent')

  await expectStatus(await changeStatus(id, 'Closed'), 200)

  for (const status of ['Cancelled', 'Closed']) {
    await expectStatus(await changeStatus(id, status), 409)
  }

  assert.equal((await saved(id)).status, 'Closed')
})

test('Rejects invalid manually requested statuses', async () => {
  const id = await createRequest()

  for (const status of ['Open', 'Matching', 'Sent', 'Pending']) {
    await expectStatus(await changeStatus(id, status), 400)
  }

  assert.equal((await saved(id)).status, 'Open')
})

test('Returns 404 when changing the status of a missing request', async () => {
  await expectStatus(await changeStatus(2147483647, 'Cancelled'), 404)
})

// Private JD downloads.

test('Streams the uploaded JD PDF privately', async () => {
  const id = await createRequest()

  for (const user of [director, officer, lead]) {
    const response = await request(`/hiring-requests/${id}/jd`, user)

    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type') ?? '', /application\/pdf/)
    assert.match(response.headers.get('content-disposition') ?? '', /inline/)
    assert.match(response.headers.get('cache-control') ?? '', /no-store/)
    assert.deepEqual(await response.arrayBuffer(), await pdf.arrayBuffer())
  }
})

test('Rejects unauthorized JD downloads', async () => {
  const id = await createRequest()

  await expectStatus(await request(`/hiring-requests/${id}/jd`), 401)
  await expectStatus(await request(`/hiring-requests/${id}/jd`, trainee), 403)
})

test('Returns 404 when downloading the JD of a missing request', async () => {
  await expectStatus(await request('/hiring-requests/2147483647/jd', officer), 404)
})

test('Returns 404 when the stored JD file is missing', async () => {
  const id = await createRequest()
  const row = await saved(id)

  await unlink(resolveStoredFile(row.path))

  await expectStatus(await request(`/hiring-requests/${id}/jd`, officer), 404)
})

const pastedJd = 'React, TypeScript, Node.js and PostgreSQL developer with REST API experience.'

test('Creates a text-only hiring request and returns its pasted JD', async () => {
  const response = await upload({ jdText: '  ' + pastedJd + '  ' }, null)
  const body = await response.json()
  assert.equal(response.status, 201, JSON.stringify(body))
  assert.equal(body.data.jdUrl, null)
  assert.equal(body.data.jdText, pastedJd)
  assert.equal(body.data.warning, null)
  assert.equal('jdFilePath' in body.data, false)
  const id = body.data.hiringRequestId
  const row = await saved(id)
  assert.equal(row.path, null)
  assert.equal(row.text, pastedJd)
  const detail = await request('/hiring-requests/' + id, officer)
  assert.equal(detail.status, 200)
  const detailBody = await detail.json()
  assert.equal(detailBody.data.jdText, pastedJd)
  assert.equal(detailBody.data.jdUrl, null)
  const download = await request('/hiring-requests/' + id + '/jd', officer)
  assert.equal(download.status, 404)
  assert.equal((await download.json()).error, 'This request has a pasted JD, not a file.')
})

test('Rejects a PDF and pasted JD together', async () => {
  const previousCount = await countTestRequests()
  const response = await upload({ jdText: pastedJd })
  const body = await response.json()
  assert.equal(response.status, 400)
  assert.ok(
    body.details.some(
      (detail: { field: string; message: string }) =>
        detail.field === 'jd' &&
        detail.message === 'Upload the JD as a PDF or paste its text, not both.',
    ),
  )
  assert.equal(await countTestRequests(), previousCount)
})

test('Rejects too short or too long pasted JDs', async () => {
  const previousCount = await countTestRequests()
  for (const jdText of ['a'.repeat(30), 'a'.repeat(20001)]) {
    const response = await upload({ jdText }, null)
    const body = await response.json()
    assert.equal(response.status, 400)
    assert.ok(body.details.some((detail: { field: string }) => detail.field === 'jdText'))
  }
  assert.equal(await countTestRequests(), previousCount)
})

test('Database refuses a request with no JD file or nonblank text', async () => {
  for (const text of [null, '   ']) {
    await assert.rejects(
      pool.query(
        `INSERT INTO HiringRequests (CompanyID, RoleTitle, DevelopersNeeded, JdFilePath, JdText, CreatedBy)
       VALUES (3, $1, 1, NULL, $2, $3)`,
        [prefix + ' missing JD', text, officer],
      ),
      { code: '23514', constraint: 'chk_jd_given' },
    )
  }
})

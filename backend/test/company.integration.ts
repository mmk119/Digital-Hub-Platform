import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'

let baseUrl: string
let close: () => Promise<void>

const director = { 'X-Dev-User-Id': '1' }
const admin = { 'X-Dev-User-Id': '2' }
const officer = { 'X-Dev-User-Id': '9' }
const trainee = { 'X-Dev-User-Id': '12' }

const companyName = `Integration Test ${randomUUID()}`
const updatedName = `${companyName} Updated`
const caseVariantName = companyName.toLowerCase()

const validCompany = {
  companyName,
  contactName: 'Ahmad Ali',
  contactEmail: 'ahmad@example.com',
  field: 'Technology',
  location: 'Beirut',
}

before(async () => {
  ;({ baseUrl, close } = await listen(app))
})

after(async () => {
  try {
    await pool.query('DELETE FROM Companies WHERE CompanyName IN ($1, $2, $3)', [
      companyName,
      updatedName,
      caseVariantName,
    ])
  } finally {
    await close()
    await pool.end()
  }
})

async function createCompany(body: unknown = validCompany, headers = officer) {
  return fetch(`${baseUrl}/api/companies`, {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
}

test('GET /api/companies requires authentication', async () => {
  const response = await fetch(`${baseUrl}/api/companies`)

  assert.equal(response.status, 401)
  await response.text()
})

test('GET /api/companies rejects trainees', async () => {
  const response = await fetch(`${baseUrl}/api/companies`, {
    headers: trainee,
  })

  assert.equal(response.status, 403)
  await response.text()
})

test('GET /api/companies lists seeded companies', async () => {
  const response = await fetch(`${baseUrl}/api/companies`, {
    headers: officer,
  })

  const body = await response.json()

  assert.equal(response.status, 200)
  assert.ok(Array.isArray(body.data))
  assert.ok(body.data.length >= 8)
})

test('Admin can read companies', async () => {
  const response = await fetch(`${baseUrl}/api/companies`, {
    headers: admin,
  })

  assert.equal(response.status, 200)
  await response.text()
})

test('GET /api/companies filters by company name', async () => {
  const response = await fetch(`${baseUrl}/api/companies?search=cedar`, { headers: director })

  const body = await response.json()

  assert.equal(response.status, 200)
  assert.equal(body.data.length, 1)
  assert.equal(body.data[0].companyName, 'Cedar Code Studio')
})

test('GET /api/companies filters by field', async () => {
  const response = await fetch(`${baseUrl}/api/companies?field=Fintech`, { headers: officer })

  const body = await response.json()

  assert.equal(response.status, 200)
  assert.ok(body.data.length > 0)

  for (const company of body.data) {
    assert.equal(company.field, 'Fintech')
  }
})

test('GET /api/companies rejects unknown query parameters', async () => {
  const response = await fetch(`${baseUrl}/api/companies?sort=name`, { headers: officer })

  assert.equal(response.status, 400)
  await response.text()
})

test('Company list returns correct placement counts', async () => {
  const response = await fetch(`${baseUrl}/api/companies?search=Cedar%20Code%20Studio`, {
    headers: officer,
  })

  const body = await response.json()

  assert.equal(response.status, 200)
  assert.equal(body.data[0].placedCount, 2)
  assert.equal(body.data[0].keptCount, 1)
})

test('Companies without placements return zero counts', async () => {
  const response = await fetch(`${baseUrl}/api/companies?search=Bekaa%20AgriTech`, {
    headers: officer,
  })

  const body = await response.json()

  assert.equal(response.status, 200)
  assert.equal(body.data[0].placedCount, 0)
  assert.equal(body.data[0].keptCount, 0)
})

test('GET /api/companies/:id returns the company profile', async () => {
  const response = await fetch(`${baseUrl}/api/companies/1`, {
    headers: officer,
  })

  const body = await response.json()

  assert.equal(response.status, 200)
  assert.equal(body.data.companyName, 'Cedar Code Studio')
  assert.equal(body.data.placedCount, 2)
  assert.equal(body.data.keptCount, 1)
  assert.equal(body.data.hiringRequests.length, 1)
  assert.equal(body.data.placements.length, 2)

  for (const placement of body.data.placements) {
    assert.ok(placement.traineeName)
    assert.ok(placement.startDate)
    assert.ok(placement.outcome)
  }
})

test('GET /api/companies/:id returns 404 for a missing company', async () => {
  const response = await fetch(`${baseUrl}/api/companies/2147483647`, { headers: officer })

  assert.equal(response.status, 404)
  await response.text()
})

test('GET /api/companies/:id rejects an invalid id', async () => {
  const response = await fetch(`${baseUrl}/api/companies/abc`, {
    headers: officer,
  })

  assert.equal(response.status, 400)
  await response.text()
})

test('POST /api/companies rejects a missing email', async () => {
  const response = await createCompany({
    companyName,
    contactName: 'Ahmad Ali',
  })

  assert.equal(response.status, 400)
  await response.text()
})

test('POST /api/companies rejects a null email', async () => {
  const response = await createCompany({
    ...validCompany,
    contactEmail: null,
  })

  assert.equal(response.status, 400)
  await response.text()
})

test('POST /api/companies rejects an invalid email', async () => {
  const response = await createCompany({
    ...validCompany,
    contactEmail: 'invalid-email',
  })

  assert.equal(response.status, 400)
  await response.text()
})

test('Admin cannot create companies', async () => {
  const response = await createCompany(validCompany, admin)

  assert.equal(response.status, 403)
  await response.text()
})

test('Company creation, duplicate detection and update work', async () => {
  const created = await createCompany()
  const createdBody = await created.json()

  assert.equal(created.status, 201)

  const company = createdBody.data

  assert.equal(company.companyName, companyName)
  assert.equal(company.contactEmail, validCompany.contactEmail)
  assert.equal(company.createdBy, 9)
  assert.ok(company.companyId > 0)

  const duplicate = await createCompany()

  assert.equal(duplicate.status, 409)
  await duplicate.text()

  const caseInsensitiveDuplicate = await createCompany({
    ...validCompany,
    companyName: caseVariantName,
  })

  const duplicateBody = await caseInsensitiveDuplicate.json()

  assert.equal(caseInsensitiveDuplicate.status, 409)
  assert.equal(duplicateBody.error, 'A company with this name already exists.')

  const invalidUpdate = await fetch(`${baseUrl}/api/companies/${company.companyId}`, {
    method: 'PUT',
    headers: {
      ...officer,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      companyName: updatedName,
      contactName: 'Updated Contact',
    }),
  })

  assert.equal(invalidUpdate.status, 400)
  await invalidUpdate.text()

  const updated = await fetch(`${baseUrl}/api/companies/${company.companyId}`, {
    method: 'PUT',
    headers: {
      ...director,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      companyName: updatedName,
      contactName: 'Updated Contact',
      contactEmail: 'updated@example.com',
    }),
  })

  const updatedBody = await updated.json()

  assert.equal(updated.status, 200)
  assert.equal(updatedBody.data.companyName, updatedName)
  assert.equal(updatedBody.data.contactName, 'Updated Contact')
  assert.equal(updatedBody.data.contactEmail, 'updated@example.com')
  assert.equal(updatedBody.data.createdBy, 9)
  assert.equal(updatedBody.data.createdAt, company.createdAt)
  assert.equal(updatedBody.data.location, null)

  const profile = await fetch(`${baseUrl}/api/companies/${company.companyId}`, { headers: officer })

  const profileBody = await profile.json()

  assert.equal(profile.status, 200)
  assert.equal(profileBody.data.companyName, updatedName)
  assert.equal(profileBody.data.placedCount, 0)
  assert.equal(profileBody.data.keptCount, 0)
})

test('PUT /api/companies/:id returns 404 for a missing company', async () => {
  const response = await fetch(`${baseUrl}/api/companies/2147483647`, {
    method: 'PUT',
    headers: {
      ...officer,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(validCompany),
  })

  assert.equal(response.status, 404)
  await response.text()
})

test('Admin cannot update companies', async () => {
  const response = await fetch(`${baseUrl}/api/companies/1`, {
    method: 'PUT',
    headers: {
      ...admin,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(validCompany),
  })

  assert.equal(response.status, 403)
  await response.text()
})

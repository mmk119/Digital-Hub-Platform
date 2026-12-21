// Needs the database: docker compose up -d, then npm run db:reset
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import jwt from 'jsonwebtoken'
import { env } from '../src/config/env'
import { hashRefreshToken } from '../src/modules/auth/authTokens'
import { listen } from './helpers'

let baseUrl: string
let close: () => Promise<void>

const PASSWORD = 'Password123!'

// Every refresh token these tests get, so after() can delete their rows
const createdTokens: string[] = []

before(async () => {
  ;({ baseUrl, close } = await listen(app))
})

after(async () => {
  await pool.query('DELETE FROM RefreshTokens WHERE TokenHash = ANY($1)', [
    createdTokens.map(hashRefreshToken),
  ])
  await close()
  await pool.end()
})

function post(path: string, body?: object, cookie = ''): Promise<Response> {
  return fetch(`${baseUrl}/api${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: body ? JSON.stringify(body) : undefined,
  })
}

// Reads the Set-Cookie lines, ex: { accessToken: 'eyJ...', refreshToken: 'a3f...' }
function cookiesOf(response: Response): Record<string, string> {
  const cookies: Record<string, string> = {}

  for (const line of response.headers.getSetCookie()) {
    const [pair] = line.split(';')
    const [name, value] = pair.split('=')
    cookies[name] = value

    if (name === 'refreshToken' && value) {
      createdTokens.push(value)
    }
  }

  return cookies
}

// Turns the cookies back into a Cookie header for the next call
function cookieHeader(cookies: Record<string, string>): string {
  return Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ')
}

async function signIn(email: string): Promise<Record<string, string>> {
  const response = await post('/auth/login', { email, password: PASSWORD })
  assert.equal(response.status, 200)
  await response.text()
  return cookiesOf(response)
}

test('Each seed role signs in and gets its own user back', async () => {
  const people = [
    { email: 'joseph.atallah@digitalhub.test', role: 'Director', isLead: false },
    { email: 'razan.aata@digitalhub.test', role: 'Admin', isLead: false },
    { email: 'rim.almahmoud@digitalhub.test', role: 'Trainer', isLead: true },
    { email: 'mohammad.dawi@digitalhub.test', role: 'Trainer', isLead: false },
    { email: 'mona.yehia@digitalhub.test', role: 'EmploymentOfficer', isLead: false },
    { email: 'jeneen.aboulaila@digitalhub.test', role: 'Trainee', isLead: false },
  ]

  for (const person of people) {
    const response = await post('/auth/login', { email: person.email, password: PASSWORD })
    const body = await response.json()
    cookiesOf(response)

    assert.equal(response.status, 200, person.email)
    assert.equal(body.data.role, person.role)
    assert.equal(body.data.isLead, person.isLead)
    assert.equal(body.data.passwordHash, undefined)
    assert.equal(body.data.isActive, undefined)
  }
})

test('Login sets two httpOnly cookies and the email is not case sensitive', async () => {
  const response = await post('/auth/login', {
    email: '  Joseph.Atallah@DigitalHub.test ',
    password: PASSWORD,
  })
  await response.text()
  cookiesOf(response)
  const lines = response.headers.getSetCookie()

  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.match(
    lines.find((line) => line.startsWith('accessToken='))!,
    /HttpOnly.*SameSite=Lax/,
  )
  assert.match(
    lines.find((line) => line.startsWith('refreshToken='))!,
    /Path=\/api\/auth.*HttpOnly/,
  )
})

test('A wrong password and a wrong email get the same 401', async () => {
  const wrongPassword = await post('/auth/login', {
    email: 'joseph.atallah@digitalhub.test',
    password: 'Password123?',
  })
  const wrongEmail = await post('/auth/login', {
    email: 'nobody@digitalhub.test',
    password: PASSWORD,
  })

  assert.equal(wrongPassword.status, 401)
  assert.equal(wrongEmail.status, 401)
  assert.deepEqual(await wrongPassword.json(), await wrongEmail.json())
  assert.deepEqual(cookiesOf(wrongPassword), {})
})

test('A turned off account gets 403 with the right password', async () => {
  const response = await post('/auth/login', {
    email: 'iyad.mansi@digitalhub.test',
    password: PASSWORD,
  })

  assert.equal(response.status, 403)
  assert.equal((await response.json()).error, 'This account is turned off. Contact the admin.')
})

test('Login refuses a missing password and unknown fields', async () => {
  const missing = await post('/auth/login', { email: 'joseph.atallah@digitalhub.test' })
  const extra = await post('/auth/login', {
    email: 'joseph.atallah@digitalhub.test',
    password: PASSWORD,
    role: 'Director',
  })

  assert.equal(missing.status, 400)
  assert.equal(extra.status, 400)
  await missing.text()
  await extra.text()
})

test('GET /api/auth/me works with the cookie and not without it', async () => {
  const cookies = await signIn('mona.yehia@digitalhub.test')

  const signedIn = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: cookieHeader(cookies) },
  })
  const nobody = await fetch(`${baseUrl}/api/auth/me`)
  const fake = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: 'accessToken=not.a.token' },
  })

  assert.equal(signedIn.status, 200)
  assert.equal((await signedIn.json()).data.fullName, 'Mona Yehia')
  assert.equal(nobody.status, 401)
  assert.equal(fake.status, 401)
  await nobody.text()
  await fake.text()
})

test('The access cookie works on other routes', async () => {
  const cookies = await signIn('joseph.atallah@digitalhub.test')
  const response = await fetch(`${baseUrl}/api/tracks`, {
    headers: { Cookie: cookieHeader(cookies) },
  })

  assert.equal(response.status, 200)
  await response.text()
})

test('Refresh gives a new pair and the old refresh token never works again', async () => {
  const first = await signIn('rim.almahmoud@digitalhub.test')

  const refreshed = await post('/auth/refresh', undefined, cookieHeader(first))
  const second = cookiesOf(refreshed)

  assert.equal(refreshed.status, 200)
  assert.equal((await refreshed.json()).data.fullName, 'Rim Al Mahmoud')
  assert.ok(second.accessToken)
  assert.notEqual(second.refreshToken, first.refreshToken)

  const reused = await post('/auth/refresh', undefined, cookieHeader(first))
  assert.equal(reused.status, 401)
  await reused.text()

  // A failed refresh leaves the cookies alone, so another tab that just refreshed stays signed in
  assert.deepEqual(cookiesOf(reused), {})

  const newPair = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: cookieHeader(second) },
  })
  assert.equal(newPair.status, 200)
  await newPair.text()
})

test('Refresh without a cookie gets 401', async () => {
  const response = await post('/auth/refresh')
  assert.equal(response.status, 401)
  await response.text()
})

test('Logout revokes the refresh token and clears both cookies', async () => {
  const cookies = await signIn('razan.aata@digitalhub.test')

  const loggedOut = await post('/auth/logout', undefined, cookieHeader(cookies))
  assert.equal(loggedOut.status, 204)
  assert.deepEqual(cookiesOf(loggedOut), { accessToken: '', refreshToken: '' })

  const refresh = await post('/auth/refresh', undefined, cookieHeader(cookies))
  assert.equal(refresh.status, 401)
  await refresh.text()
})

test('The database keeps only a hash of the refresh token', async () => {
  const cookies = await signIn('mohammad.dawi@digitalhub.test')
  const result = await pool.query(
    'SELECT COUNT(*)::int AS "count" FROM RefreshTokens WHERE TokenHash = $1',
    [cookies.refreshToken],
  )

  assert.equal(result.rows[0].count, 0)
})

test('The access token holds only the id and the role, signed with our secret', async () => {
  const cookies = await signIn('mohammad.kassem@digitalhub.test')
  const payload = jwt.verify(cookies.accessToken, env.jwtAccessSecret) as jwt.JwtPayload

  assert.equal(payload.sub, '10')
  assert.equal(payload.role, 'Trainee')
  // No name, email or anything else about the person rides in the token
  assert.deepEqual(Object.keys(payload).sort(), ['exp', 'iat', 'role', 'sub'])
})

test('A signed in request trusts the role in the token and does not read Users', async () => {
  // Jeneen is a trainee in the database. A token signed with our secret that says Director
  // is believed, which shows the role comes from the token. That is why the secret stays secret.
  const token = jwt.sign({ role: 'Director' }, env.jwtAccessSecret, {
    subject: '12',
    expiresIn: 60,
    algorithm: 'HS256',
  })
  const response = await fetch(`${baseUrl}/api/staff`, {
    headers: { Cookie: `accessToken=${token}` },
  })

  assert.equal(response.status, 200)
  await response.text()
})

test('A forged, old or broken token is refused', async () => {
  const cases = [
    // Signed with another secret
    jwt.sign({ role: 'Director' }, 'not-our-secret-not-our-secret-not-our', {
      subject: '1',
      algorithm: 'HS256',
    }),
    // From before the role was in the token
    jwt.sign({}, env.jwtAccessSecret, { subject: '1', algorithm: 'HS256' }),
    // A role that doesn't exist
    jwt.sign({ role: 'Hacker' }, env.jwtAccessSecret, { subject: '1', algorithm: 'HS256' }),
    // Expired
    jwt.sign({ role: 'Director' }, env.jwtAccessSecret, {
      subject: '1',
      expiresIn: -10,
      algorithm: 'HS256',
    }),
  ]

  for (const token of cases) {
    const response = await fetch(`${baseUrl}/api/tracks`, {
      headers: { Cookie: `accessToken=${token}` },
    })
    assert.equal(response.status, 401)
    await response.text()
  }
})

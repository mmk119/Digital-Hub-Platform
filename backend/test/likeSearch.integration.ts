// Every list search treats % and _ as text, like the top bar search, not as "match anything"
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'

let baseUrl: string
let close: () => Promise<void>

before(async () => {
  ;({ baseUrl, close } = await listen(app))
})

after(async () => {
  await close()
  await pool.end()
})

async function count(path: string): Promise<number> {
  const response = await fetch(`${baseUrl}/api${path}`, { headers: { 'X-Dev-User-Id': '1' } })
  assert.equal(response.status, 200, path)
  const body = (await response.json()) as { data: unknown[] }
  return body.data.length
}

const lists = ['/staff?search=', '/trainees?search=', '/companies?search=', '/tracks?search=']

test('% and _ alone find nothing in the staff, trainee, company and track lists', async () => {
  for (const list of lists) {
    for (const text of ['%', '_', '%25%25', '\\']) {
      assert.equal(await count(list + encodeURIComponent(text)), 0, list + text)
    }
  }
  assert.equal(await count('/companies?field=' + encodeURIComponent('%')), 0)
})

test('Normal searches still find by part of a name, in any letter case', async () => {
  assert.ok((await count('/staff?search=rim')) >= 1)
  assert.ok((await count('/trainees?search=bilal')) >= 1)
  assert.ok((await count('/companies?search=PHOENICIAN')) >= 1)
  assert.ok((await count('/companies?field=fintech')) >= 1)
  assert.equal(await count('/tracks?search=stack'), 1)
})

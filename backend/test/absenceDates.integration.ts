// Date boundaries use the same Beirut clock as the service.
import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './absenceFixture'
test('Beirut allows seven days back, rejects eight and reversed dates', async (t) => {
  const { create } = await fixture(t)
  assert.equal((await create(7)).code, 201)
  const old = await create(8)
  assert.equal(old.code, 400)
  assert.equal(old.details[0].field, 'startDate')
  assert.equal(old.details[0].message, 'You can request an absence for the last 7 days at most.')
  assert.equal((await create(0, 1)).code, 400)
})

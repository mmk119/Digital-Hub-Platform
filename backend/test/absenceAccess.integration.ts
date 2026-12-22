// A request belongs to one trainee and is visible only to eligible staff.
import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './absenceFixture'
test('Scope lists and decisions, review once, then prefill the draft', async (t) => {
  const { call, cohort, trainee, days, create, review } = await fixture(t)
  const { id } = (await create()).data
  const path = 'absence-requests?status=Pending&cohortId=' + cohort
  for (const user of [1, 2, 3]) assert.equal((await call(user, path)).data[0].id, id)
  assert.deepEqual((await call(4, path)).data, [])
  assert.equal((await review(id, 'Approved', 4)).code, 404)
  assert.equal((await call(trainee, path)).code, 403)
  assert.equal((await call(trainee, 'me/absence-requests')).data.length, 1)
  assert.equal(
    (await call(12, 'me/absence-requests')).data.some((r: { id: number }) => r.id === id),
    false,
  )
  const result = await review(id)
  assert.equal(result.data.reviewedBy, 3)
  assert.ok(result.data.reviewedAt)
  assert.equal((await review(id, 'Rejected')).code, 409)
  const draft = await call(3, 'cohorts/' + cohort + '/attendance-days/' + days[0])
  assert.equal(draft.data.records[0].status, 'Excused')
  const next = (await create()).data.id
  const decisions = await Promise.all([review(next, 'Rejected', 1), review(next, 'Rejected', 2)])
  assert.deepEqual(decisions.map((x) => x.code).sort(), [200, 409])
})

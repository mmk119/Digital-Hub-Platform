// Passwords: one cost for everyone, so a sign in takes the same time whether the email exists or not
import assert from 'node:assert/strict'
import test from 'node:test'
import bcrypt from 'bcryptjs'
import {
  PASSWORD_HASH_COST,
  checkPassword,
  hashPassword,
  needsNewHash,
} from '../src/utils/password'

test('Every new password is hashed with cost 12', async () => {
  assert.equal(PASSWORD_HASH_COST, 12)
  assert.equal(bcrypt.getRounds(await hashPassword('Password123!')), 12)
})

test('checkPassword: the right password matches, a wrong one or an unknown email never does', async () => {
  const hash = await hashPassword('Password123!')
  assert.equal(await checkPassword('Password123!', hash), true)
  assert.equal(await checkPassword('Password123?', hash), false)
  assert.equal(await checkPassword('Password123!', undefined), false)
  assert.equal(await checkPassword('', undefined), false)
})

test('An unknown email takes about as long as a wrong password', async () => {
  const hash = await hashPassword('Password123!')
  await checkPassword('warm up', undefined)
  const time = async (value: string | undefined) => {
    const runs: number[] = []
    for (let i = 0; i < 3; i++) {
      const start = performance.now()
      await checkPassword('Wrong password 1', value)
      runs.push(performance.now() - start)
    }
    return runs.sort((a, b) => a - b)[1]
  }
  const wrongPassword = await time(hash)
  const unknownEmail = await time(undefined)
  // A cost 10 hash would take about a quarter of the time, so half is a safe line
  assert.ok(unknownEmail > wrongPassword / 2, `${unknownEmail} ms vs ${wrongPassword} ms`)
})

test('needsNewHash: an older cost 10 hash is replaced, a cost 12 one and a broken one are not', async () => {
  assert.equal(needsNewHash(await bcrypt.hash('x', 10)), true)
  assert.equal(needsNewHash(await hashPassword('x')), false)
  assert.equal(needsNewHash('disabled'), false)
})

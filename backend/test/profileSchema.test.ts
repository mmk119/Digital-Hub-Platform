// Trainees module: Tests the LinkedIn and portfolio rules.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { profileSchema } from '../src/modules/trainees/profileSchema'

const base = { phone: null, githubUrl: null, bio: null, skills: null }
const parse = (changes: object) => profileSchema.safeParse({ ...base, ...changes })
const messageOf = (changes: object) => parse(changes).error?.issues[0]?.message

test('LinkedIn accepts profile addresses with and without www', () => {
  for (const linkedinUrl of [
    'https://www.linkedin.com/in/name',
    'https://linkedin.com/in/name-123/',
  ]) {
    assert.equal(parse({ linkedinUrl }).success, true, linkedinUrl)
  }
})

test('LinkedIn rejects other domains, other paths, HTTP and long addresses', () => {
  for (const linkedinUrl of [
    'https://example.com/in/name',
    'https://linkedin.com.evil.test/in/name',
    'https://www.linkedin.com/company/name',
    'https://www.linkedin.com/in/',
    'http://www.linkedin.com/in/name',
    'not a url',
    'https://linkedin.com/in/' + 'a'.repeat(232),
  ]) {
    assert.equal(messageOf({ linkedinUrl }), 'Enter a LinkedIn profile URL.', linkedinUrl)
  }
})

test('Portfolio accepts HTTPS up to 255 characters only', () => {
  const longest = 'https://example.com/' + 'a'.repeat(235)
  assert.equal(parse({ portfolioUrl: longest }).success, true)
  for (const portfolioUrl of [
    longest + 'a',
    'http://example.com',
    'https://',
    'https:example.com',
    'https://exa mple.com',
    'javascript:alert(1)',
  ]) {
    assert.equal(
      messageOf({ portfolioUrl }),
      'Enter a link that starts with https://.',
      portfolioUrl,
    )
  }
})

test('Links that are left out, null or empty mean none', () => {
  for (const changes of [{}, { linkedinUrl: null, portfolioUrl: '' }, { linkedinUrl: '  ' }]) {
    const data = parse(changes).data
    assert.equal(data?.linkedinUrl, null)
    assert.equal(data?.portfolioUrl, null)
  }
})

import { test } from 'vitest'
import assert from 'node:assert/strict'
import { authConfigProblems } from '../../src/runtime/auth/config-check'

const SECRET = 'x'.repeat(32)

test('a production server needs a strong session secret', () => {
  assert.equal(authConfigProblems({ sessionSecret: '', siteUrl: 'https://klant.nl' }).length, 1)
  assert.equal(authConfigProblems({ sessionSecret: 'short', siteUrl: 'https://klant.nl' }).length, 1)
  assert.deepEqual(authConfigProblems({ sessionSecret: SECRET, siteUrl: 'https://klant.nl' }), [])
})

test('a production server needs its public https address for the links in mails', () => {
  assert.equal(authConfigProblems({ sessionSecret: SECRET, siteUrl: undefined }).length, 1)
  assert.equal(authConfigProblems({ sessionSecret: SECRET, siteUrl: 'http://klant.nl' }).length, 1)
  assert.equal(authConfigProblems({ sessionSecret: SECRET, siteUrl: 'https://localhost:3000' }).length, 1)
  assert.equal(authConfigProblems({ sessionSecret: SECRET, siteUrl: 'not a url' }).length, 1)
})

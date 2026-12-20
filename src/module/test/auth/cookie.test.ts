import { test } from 'vitest'
import assert from 'node:assert/strict'
import { withoutCookie } from '../../src/runtime/auth/cookie'

test('withoutCookie removes one cookie from a Cookie header and keeps the rest', () => {
  assert.equal(withoutCookie('a=1; studio-session=Fe26.x; b=2', 'studio-session'), 'a=1; b=2')
  assert.equal(withoutCookie('studio-session=Fe26.x', 'studio-session'), '')
  assert.equal(withoutCookie('studio-session-check=true; studio-session=x', 'studio-session'), 'studio-session-check=true')
  assert.equal(withoutCookie(undefined, 'studio-session'), '')
})

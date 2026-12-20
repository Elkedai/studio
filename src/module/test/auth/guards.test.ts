import { test } from 'vitest'
import assert from 'node:assert/strict'
import { isSameOrigin, safeRedirect } from '../../src/runtime/auth/origin'

test('isSameOrigin accepts the own host only', () => {
  assert.equal(isSameOrigin('https://a.nl', 'a.nl'), true)
  assert.equal(isSameOrigin('https://a.nl:8443', 'a.nl:8443'), true)
  assert.equal(isSameOrigin('https://evil.nl', 'a.nl'), false)
  assert.equal(isSameOrigin('https://a.nl.evil.nl', 'a.nl'), false)
  assert.equal(isSameOrigin(undefined, 'a.nl'), false)
  assert.equal(isSameOrigin('null', 'a.nl'), false)
  assert.equal(isSameOrigin('https://a.nl', undefined), false)
})

test('safeRedirect keeps paths on the own site', () => {
  assert.equal(safeRedirect('/blog'), '/blog')
  assert.equal(safeRedirect('/blog?x=1#y'), '/blog?x=1#y')
  assert.equal(safeRedirect('//evil.nl'), '/')
  assert.equal(safeRedirect('/\\evil.nl'), '/')
  assert.equal(safeRedirect('https://evil.nl'), '/')
  assert.equal(safeRedirect(undefined), '/')
  assert.equal(safeRedirect(['/a', '/b']), '/')
})

test('safeRedirect refuses control characters browsers strip into //host', () => {
  assert.equal(safeRedirect('/\t/evil.com'), '/')
  assert.equal(safeRedirect('/\n/evil.com'), '/')
  assert.equal(safeRedirect('/\r/evil.com'), '/')
  assert.equal(safeRedirect('/blog\u0000'), '/')
  assert.equal(safeRedirect('/blog\\x'), '/')
})

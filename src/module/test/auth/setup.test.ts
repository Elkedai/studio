import { test } from 'vitest'
import assert from 'node:assert/strict'
import { assertAuthPagesAvailable, authRouteRules, authRuntimeDefaults, resolveAuthOptions } from '../../src/elkedai-auth-config'

test('resolveAuthOptions: on with true or an object, defaults pages and turnstile on', () => {
  assert.deepEqual(resolveAuthOptions(true), { pages: true, turnstile: true, siteName: '' })
  assert.deepEqual(resolveAuthOptions({}), { pages: true, turnstile: true, siteName: '' })
  assert.deepEqual(resolveAuthOptions({ turnstile: false, siteName: 'Doom' }), { pages: true, turnstile: false, siteName: 'Doom' })
  assert.equal(resolveAuthOptions(undefined), null)
  assert.equal(resolveAuthOptions(false), null)
})

test('authRouteRules: login pages and auth APIs are not cached or indexed', () => {
  const rules = authRouteRules('/cms')
  assert.deepEqual(rules['/cms/**']!.headers, {
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow',
  })
  assert.deepEqual(rules['/api/auth/**']!.headers, { 'Cache-Control': 'no-store' })
  assert.deepEqual(rules['/api/studio/**']!.headers, { 'Cache-Control': 'no-store' })
  assert.ok(authRouteRules('/beheer/')['/beheer/**'])
})

test('authRuntimeDefaults: Mailpit and Turnstile test keys in dev only', () => {
  const dev = authRuntimeDefaults(true)
  assert.equal(dev.smtp.host, 'localhost')
  assert.equal(dev.smtp.port, 1025)
  assert.equal(dev.smtp.from, 'Website <noreply@example.test>')
  assert.equal(dev.turnstile.secretKey, '1x0000000000000000000000000000000AA')
  assert.equal(dev.public.turnstile.siteKey, '1x00000000000000000000AA')
  const prod = authRuntimeDefaults(false)
  assert.deepEqual(prod.smtp, { host: '', port: 587, secure: false, user: '', pass: '', from: '' })
  assert.equal(prod.turnstile.secretKey, '')
  assert.equal(prod.public.turnstile.siteKey, '')
})

test('assertAuthPagesAvailable: login pages need Nuxt pages, fails loudly when they are off', () => {
  assert.throws(() => assertAuthPagesAvailable({ enabled: false }, true), /pages/)
  assert.throws(() => assertAuthPagesAvailable(false, true), /pages/)
  assert.doesNotThrow(() => assertAuthPagesAvailable({ enabled: true }, true))
  assert.doesNotThrow(() => assertAuthPagesAvailable(true, true))
  // auth.pages: false: the site brings its own pages, nothing to check.
  assert.doesNotThrow(() => assertAuthPagesAvailable({ enabled: false }, false))
})

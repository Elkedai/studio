import { test } from 'vitest'
import assert from 'node:assert/strict'
import { resolveSiteUrl } from '../../src/runtime/auth/site-url'

test('resolveSiteUrl: site config first, then NUXT_SITE_URL', () => {
  assert.equal(resolveSiteUrl({ siteConfigUrl: 'https://a.nl', envSiteUrl: 'https://b.nl', dev: false }), 'https://a.nl')
  assert.equal(resolveSiteUrl({ envSiteUrl: 'https://b.nl', ddevUrl: 'https://c.ddev.site', dev: false }), 'https://b.nl')
})

test('resolveSiteUrl: in dev the DDEV URL, then the request origin', () => {
  assert.equal(resolveSiteUrl({ ddevUrl: 'https://c.ddev.site', requestOrigin: 'http://localhost:3000', dev: true }), 'https://c.ddev.site')
  assert.equal(resolveSiteUrl({ requestOrigin: 'http://localhost:3000', dev: true }), 'http://localhost:3000')
})

test('resolveSiteUrl: production never trusts DDEV or the request Host', () => {
  assert.equal(resolveSiteUrl({ ddevUrl: 'https://c.ddev.site', requestOrigin: 'https://evil.example', dev: false }), undefined)
  // nuxt-site-config without a configured url falls back to its own placeholders: ignore empty values.
  assert.equal(resolveSiteUrl({ siteConfigUrl: '', envSiteUrl: 'https://b.nl', dev: false }), 'https://b.nl')
})

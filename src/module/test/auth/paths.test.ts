import { test } from 'vitest'
import assert from 'node:assert/strict'
import { authPaths } from '../../src/runtime/auth/paths'
import { passwordLinkFor } from '../../src/runtime/auth/mail-templates'

test('authPaths derives the login pages from the Studio route', () => {
  assert.deepEqual(authPaths('/cms'), {
    base: '/cms',
    login: '/cms/inloggen',
    forgot: '/cms/wachtwoord-vergeten',
    setPassword: '/cms/wachtwoord-instellen',
  })
  assert.equal(authPaths('/beheer/').login, '/beheer/inloggen')
  assert.equal(authPaths('/beheer/').base, '/beheer')
})

test('passwordLinkFor follows another Studio route, the token after #', () => {
  assert.equal(passwordLinkFor('https://x.nl', 't', '/beheer'), 'https://x.nl/beheer/wachtwoord-instellen#token=t')
  assert.equal(passwordLinkFor('https://x.nl', 't'), 'https://x.nl/cms/wachtwoord-instellen#token=t')
})

import { test } from 'vitest'
import assert from 'node:assert/strict'
import { isValidEmail } from '../../src/runtime/auth/email'

test('isValidEmail accepts normal addresses', () => {
  for (const email of ['jan@klant.nl', 'jan.de-vries+cms@sub.klant.co.uk', 'a_b%c@x.io']) assert.equal(isValidEmail(email), true, email)
})

test('isValidEmail refuses what storage keys or mailers would read differently', () => {
  for (const email of ['jan@klant.nl?1', '/jan@klant.nl', 'jan@klant.nl:', 'a,b@x.nl', 'sa@x.nl?,evil@y.nl', '"a"@x.nl', 'jan@klant', 'jan @klant.nl', 'jan@klant.nl\n', 'JAN@KLANT.NL', '', `${'a'.repeat(250)}@x.nl`]) {
    assert.equal(isValidEmail(email), false, JSON.stringify(email))
  }
})

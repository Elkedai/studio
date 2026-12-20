import { test } from 'vitest'
import assert from 'node:assert/strict'
import { passwordLinkFor, renderAuthMail, renderCodeMail } from '../../src/runtime/auth/mail-templates'

const link = 'https://example.nl/cms/wachtwoord-instellen?token=abc'

test('invite mail names the site, carries the link and says it lasts 7 days', () => {
  const mail = renderAuthMail({ purpose: 'invite', siteName: 'Bakkerij Jansen', link, invitedBy: 'Piet' })
  assert.match(mail.subject, /Bakkerij Jansen/)
  assert.ok(mail.text.includes(link))
  assert.match(mail.text, /7 dagen/)
  assert.match(mail.text, /Piet/)
  assert.ok(mail.html.includes(link))
})

test('reset mail says the link lasts 1 hour', () => {
  const mail = renderAuthMail({ purpose: 'reset', siteName: 'Bakkerij Jansen', link })
  assert.match(mail.text, /1 uur/)
  assert.ok(mail.text.includes(link))
})

test('html escapes the site name', () => {
  const mail = renderAuthMail({ purpose: 'reset', siteName: 'A <b> & co', link })
  assert.ok(mail.html.includes('A &lt;b&gt; &amp; co'))
  assert.ok(!mail.html.includes('<b>'))
})

test('password link carries the token after #, never in the query string', () => {
  const href = passwordLinkFor('https://klant.nl', 'tok_en-1')
  assert.equal(href, 'https://klant.nl/cms/wachtwoord-instellen#token=tok_en-1')
})

test('login code mail shows the code, its lifetime and a warning', () => {
  const mail = renderCodeMail({ siteName: 'Bakkerij <Jansen>', code: '483920' })
  assert.match(mail.subject, /483920/)
  assert.match(mail.text, /483920/)
  assert.match(mail.text, /10 minuten/)
  assert.match(mail.text, /wachtwoord/i)
  assert.ok(mail.html.includes('Bakkerij &lt;Jansen&gt;'))
})

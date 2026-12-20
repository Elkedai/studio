import { test } from 'vitest'
import assert from 'node:assert/strict'
import { changePassword, logoutOtherSessions, renameUser } from '../../src/runtime/auth/account'
import { hashPassword, verifyPassword } from '../../src/runtime/auth/password'
import { renderPasswordChangedMail } from '../../src/runtime/auth/mail-templates'
import type { AuthUser } from '../../src/runtime/auth/store'

const userOf = (result: { user: AuthUser } | { problem: string }) => (result as { user: AuthUser }).user

const base: AuthUser = { email: 'anna@example.nl', name: 'Anna', role: 'editor', sessionVersion: 3, createdAt: '2026-01-01' }

test('renameUser trims and caps the name at 100 characters', () => {
  assert.deepEqual(renameUser(base, '  Anna de Vries  '), { user: { ...base, name: 'Anna de Vries' } })
  assert.equal(userOf(renameUser(base, 'x'.repeat(150))).name.length, 100)
})

test('renameUser refuses an empty or non-text name and keeps the session version', () => {
  assert.deepEqual(renameUser(base, '   '), { problem: 'Vul je naam in.' })
  assert.deepEqual(renameUser(base, 42), { problem: 'Vul je naam in.' })
  assert.equal(userOf(renameUser(base, 'Bo')).sessionVersion, 3)
})

test('changePassword needs the current password', async () => {
  const user = { ...base, passwordHash: await hashPassword('oud wachtwoord 123') }
  assert.deepEqual(await changePassword(user, 'fout wachtwoord 1', 'nieuw wachtwoord 456'), { problem: 'Je huidige wachtwoord klopt niet.', field: 'current' })
})

test('changePassword checks the new password like the reset form', async () => {
  const user = { ...base, passwordHash: await hashPassword('oud wachtwoord 123') }
  const result = await changePassword(user, 'oud wachtwoord 123', 'kort') as { problem: string, field: string }
  assert.equal(result.field, 'password')
  assert.match(result.problem, /minimaal 12 tekens/)
})

test('changePassword refuses the same password again', async () => {
  const user = { ...base, passwordHash: await hashPassword('oud wachtwoord 123') }
  assert.deepEqual(await changePassword(user, 'oud wachtwoord 123', 'oud wachtwoord 123'), { problem: 'Kies een ander wachtwoord dan je huidige.', field: 'password' })
})

test('changePassword stores the new hash and raises the session version (other devices log out)', async () => {
  const user = { ...base, passwordHash: await hashPassword('oud wachtwoord 123') }
  const { user: updated } = await changePassword(user, 'oud wachtwoord 123', 'nieuw wachtwoord 456') as { user: AuthUser }
  assert.equal(updated.sessionVersion, 4)
  assert.equal(await verifyPassword('nieuw wachtwoord 456', updated.passwordHash), true)
  assert.equal(await verifyPassword('oud wachtwoord 123', updated.passwordHash), false)
})

test('logoutOtherSessions raises the session version only', () => {
  assert.deepEqual(logoutOtherSessions(base), { ...base, sessionVersion: 4 })
})

test('password-changed mail names the site and says what to do if it was not you', () => {
  const mail = renderPasswordChangedMail({ siteName: 'Bakkerij <Jansen>' })
  assert.match(mail.subject, /wachtwoord is gewijzigd/i)
  assert.match(mail.text, /Wachtwoord vergeten/)
  assert.ok(mail.html.includes('Bakkerij &lt;Jansen&gt;'))
  assert.ok(!mail.html.includes('<Jansen>'))
})

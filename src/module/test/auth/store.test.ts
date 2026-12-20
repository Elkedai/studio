import { test } from 'vitest'
import assert from 'node:assert/strict'
import { createStorage } from 'unstorage'
import memoryDriver from 'unstorage/drivers/memory'
import {
  consumeToken, createToken, deleteUser, getUser, listUsers, normalizeEmail, parseEmailList, roleOf, saveUser, userStatus,
} from '../../src/runtime/auth/store'
import type { AuthUser } from '../../src/runtime/auth/store'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

function user(email: string, extra: Partial<AuthUser> = {}): AuthUser {
  return { email, name: 'Test', role: 'editor', sessionVersion: 0, createdAt: '2026-12-19T00:00:00.000Z', ...extra }
}

test('normalizeEmail trims and lowercases', () => {
  assert.equal(normalizeEmail(' A@B.nl '), 'a@b.nl')
})

test('parseEmailList splits on commas, semicolons and whitespace, without duplicates', () => {
  assert.deepEqual(parseEmailList(' A@b.nl; c@d.nl,\na@b.nl  '), ['a@b.nl', 'c@d.nl'])
  assert.deepEqual(parseEmailList(undefined), [])
})

test('roleOf makes env superadmins superadmin, others keep their stored role', () => {
  assert.equal(roleOf(user('boss@elkedai.nl', { role: 'admin' }), ['boss@elkedai.nl']), 'superadmin')
  assert.equal(roleOf(user('a@b.nl', { role: 'admin' }), ['boss@elkedai.nl']), 'admin')
})

test('getUser finds a saved user whatever the e-mail casing', async () => {
  const storage = createStorage({ driver: memoryDriver() })
  await saveUser(storage, user('A@b.nl'))
  assert.equal((await getUser(storage, ' a@B.NL'))?.email, 'a@b.nl')
  assert.equal(await getUser(storage, 'x@y.nl'), null)
})

test('e-mail variants that storage keys would fold together never reach a user', async () => {
  const storage = createStorage({ driver: memoryDriver() })
  await saveUser(storage, user('a@b.nl'))
  for (const variant of ['a@b.nl?1', '/a@b.nl', 'a@b.nl:', 'a@b.nl?,evil@x.nl']) {
    assert.equal(await getUser(storage, variant), null, variant)
  }
  await assert.rejects(saveUser(storage, user('sa@b.nl?,evil@x.nl')))
})

test('a token works once and returns e-mail and purpose', async () => {
  const storage = createStorage({ driver: memoryDriver() })
  await saveUser(storage, user('a@b.nl'))
  const token = await createToken(storage, 'a@b.nl', 'reset', 0)
  assert.deepEqual(await consumeToken(storage, token, 1), { email: 'a@b.nl', purpose: 'reset' })
  assert.equal(await consumeToken(storage, token, 2), null)
})

test('a reset link expires after 1 hour, an invite after 7 days', async () => {
  const storage = createStorage({ driver: memoryDriver() })
  await saveUser(storage, user('a@b.nl'))
  const reset = await createToken(storage, 'a@b.nl', 'reset', 0)
  assert.equal(await consumeToken(storage, reset, HOUR + 1), null)

  await saveUser(storage, user('c@d.nl'))
  const invite = await createToken(storage, 'c@d.nl', 'invite', 0)
  assert.equal(await consumeToken(storage, invite, 7 * DAY + 1), null)
  const invite2 = await createToken(storage, 'c@d.nl', 'invite', 0)
  assert.deepEqual(await consumeToken(storage, invite2, 7 * DAY - 1), { email: 'c@d.nl', purpose: 'invite' })
})

test('a newer token makes the previous one invalid', async () => {
  const storage = createStorage({ driver: memoryDriver() })
  await saveUser(storage, user('a@b.nl'))
  const first = await createToken(storage, 'a@b.nl', 'reset', 0)
  const second = await createToken(storage, 'a@b.nl', 'reset', 0)
  assert.equal(await consumeToken(storage, first, 1), null)
  assert.deepEqual(await consumeToken(storage, second, 1), { email: 'a@b.nl', purpose: 'reset' })
})

test('a token of a deleted user no longer works', async () => {
  const storage = createStorage({ driver: memoryDriver() })
  await saveUser(storage, user('a@b.nl'))
  const token = await createToken(storage, 'a@b.nl', 'invite', 0)
  await deleteUser(storage, 'a@b.nl')
  assert.equal(await consumeToken(storage, token, 1), null)
})

test('listUsers returns only users, userStatus tells invited from active', async () => {
  const storage = createStorage({ driver: memoryDriver() })
  await saveUser(storage, user('a@b.nl'))
  await saveUser(storage, user('c@d.nl', { passwordHash: 'scrypt$x$y' }))
  await createToken(storage, 'a@b.nl', 'invite', 0)
  const users = await listUsers(storage)
  assert.deepEqual(users.map(u => u.email).sort(), ['a@b.nl', 'c@d.nl'])
  assert.equal(userStatus(users.find(u => u.email === 'a@b.nl')!), 'invited')
  assert.equal(userStatus(users.find(u => u.email === 'c@d.nl')!), 'active')
})

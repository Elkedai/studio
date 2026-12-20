import { test } from 'vitest'
import assert from 'node:assert/strict'
import { createStorage } from 'unstorage'
import memoryDriver from 'unstorage/drivers/memory'
import { createLoginChallenge, verifyLoginCode, CODE_ATTEMPTS } from '../../src/runtime/auth/mfa'

const MIN = 60_000
const storage = () => createStorage({ driver: memoryDriver() })

test('a fresh 6-digit code works once', async () => {
  const s = storage()
  const { challengeId, code } = await createLoginChallenge(s, 'a@b.nl', { now: 0 })
  assert.match(code, /^\d{6}$/)
  assert.equal(await verifyLoginCode(s, 'a@b.nl', challengeId, code, 1000), 'ok')
  assert.equal(await verifyLoginCode(s, 'a@b.nl', challengeId, code, 2000), 'expired')
})

test('the code expires after 10 minutes', async () => {
  const s = storage()
  const { challengeId, code } = await createLoginChallenge(s, 'a@b.nl', { now: 0 })
  assert.equal(await verifyLoginCode(s, 'a@b.nl', challengeId, code, 10 * MIN + 1), 'expired')
})

test(`after ${CODE_ATTEMPTS} wrong codes even the right one is refused`, async () => {
  const s = storage()
  const { challengeId, code } = await createLoginChallenge(s, 'a@b.nl', { now: 0 })
  const wrong = code === '000000' ? '111111' : '000000'
  for (let i = 1; i < CODE_ATTEMPTS; i++) assert.equal(await verifyLoginCode(s, 'a@b.nl', challengeId, wrong, i), 'wrong')
  assert.equal(await verifyLoginCode(s, 'a@b.nl', challengeId, wrong, 10), 'locked')
  assert.equal(await verifyLoginCode(s, 'a@b.nl', challengeId, code, 11), 'expired')
})

test('a new login replaces the previous code', async () => {
  const s = storage()
  const first = await createLoginChallenge(s, 'a@b.nl', { now: 0 })
  const second = await createLoginChallenge(s, 'a@b.nl', { now: 1 })
  assert.equal(await verifyLoginCode(s, 'a@b.nl', first.challengeId, first.code, 2), 'expired')
  assert.equal(await verifyLoginCode(s, 'a@b.nl', second.challengeId, second.code, 3), 'ok')
})

test('a fixed code (local development) is used when given', async () => {
  const s = storage()
  const { challengeId, code } = await createLoginChallenge(s, 'a@b.nl', { now: 0, fixedCode: '123456' })
  assert.equal(code, '123456')
  assert.equal(await verifyLoginCode(s, 'a@b.nl', challengeId, '123456', 1), 'ok')
})

test('a code for another browser (other challenge id) is refused', async () => {
  const s = storage()
  const { code } = await createLoginChallenge(s, 'a@b.nl', { now: 0 })
  assert.equal(await verifyLoginCode(s, 'a@b.nl', 'someone-elses-id', code, 1), 'expired')
})

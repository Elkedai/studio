import { test } from 'vitest'
import assert from 'node:assert/strict'
import { clearHits, isOverLimit, isRateLimited, recordHit, trackedKeys } from '../../src/runtime/auth/rate-limit'

test('isOverLimit only looks; recordHit counts', () => {
  const key = `t1-${Math.random()}`
  for (let i = 0; i < 3; i++) assert.equal(isOverLimit(key, 3, 60_000), false)
  for (let i = 0; i < 3; i++) recordHit(key)
  assert.equal(isOverLimit(key, 3, 60_000), true)
})

test('clearHits resets a key (successful login)', () => {
  const key = `t2-${Math.random()}`
  for (let i = 0; i < 5; i++) recordHit(key)
  clearHits(key)
  assert.equal(isOverLimit(key, 3, 60_000), false)
})

test('isRateLimited counts before the work, so parallel requests cannot all slip through', () => {
  const key = `t3-${Math.random()}`
  const results = Array.from({ length: 8 }, () => isRateLimited(key, 5, 60_000))
  assert.deepEqual(results, [false, false, false, false, false, true, true, true])
})

test('a pure check does not create entries, and the map has a hard cap', () => {
  const before = trackedKeys()
  isOverLimit(`t4-${Math.random()}`, 5, 60_000)
  assert.equal(trackedKeys(), before)
  for (let i = 0; i < 25_000; i++) recordHit(`flood-${i}`)
  assert.ok(trackedKeys() <= 10_000, `${trackedKeys()} keys`)
})

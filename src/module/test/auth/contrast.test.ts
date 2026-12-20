import { test } from 'vitest'
import assert from 'node:assert/strict'
import { readablePrimary } from '../../src/runtime/auth/contrast'

test('readablePrimary: keeps a brand colour with 4.5:1 on white', () => {
  assert.equal(readablePrimary('#0b5cad'), '#0b5cad')
  assert.equal(readablePrimary('#111827'), '#111827')
  assert.equal(readablePrimary('#000'), '#000')
})

test('readablePrimary: falls back to #111827 when white text or links on white would fail AA', () => {
  assert.equal(readablePrimary('#f5a623'), '#111827')
  assert.equal(readablePrimary('#fff'), '#111827')
  assert.equal(readablePrimary('#777777'), '#111827')
})

test('readablePrimary: empty or unreadable values get the default', () => {
  assert.equal(readablePrimary(undefined), '#111827')
  assert.equal(readablePrimary(''), '#111827')
  assert.equal(readablePrimary('tomato'), '#111827')
})

import { test } from 'vitest'
import assert from 'node:assert/strict'
import { contrastRatio, readableColor } from '../../src/runtime/theme/contrast'

test('contrastRatio: black on white is 21, same colour is 1', () => {
  assert.equal(contrastRatio('#000', '#fff')!.toFixed(2), '21.00')
  assert.equal(contrastRatio('#111827', '#111827'), 1)
})

test('contrastRatio: known pairs from the tokens', () => {
  assert.equal(contrastRatio('#646b77', '#f3f4f6')!.toFixed(2), '4.88')
  assert.equal(contrastRatio('#838a95', '#f3f4f6')!.toFixed(2), '3.16')
})

test('contrastRatio: null for non-hex', () => {
  assert.equal(contrastRatio('tomato', '#fff'), null)
})

test('readableColor: keeps trimmed hex that passes every background', () => {
  assert.equal(readableColor('  #2B5FAD ', ['#ffffff'], 4.5, '#111827'), '#2B5FAD')
})

test('readableColor: falls back when one background fails', () => {
  assert.equal(readableColor('#6b7280', ['#ffffff', '#f3f4f6'], 4.5, '#2451d6'), '#2451d6')
})

test('readableColor: falls back for non-strings, empty, named and injected values', () => {
  for (const v of [undefined, 42, '', 'tomato', 'red; } * { display: none', '#12345'])
    assert.equal(readableColor(v, ['#ffffff'], 4.5, '#111827'), '#111827')
})

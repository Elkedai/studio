import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import { contrastRatio } from '../../src/runtime/theme/contrast'
import { CONTRAST_RULES, TOKENS, UI_MAP, RADII, resolveTokens } from '../../src/runtime/theme/tokens'

const BRAND_MSG = (v: string) => `[studio] studio.elkedai.brandColor "${v}" is not a hex colour with 4.5:1 on white; using #111827.`
const ACCENT_MSG = (v: string) => `[studio] studio.elkedai.accentColor "${v}" is not a hex colour with 4.5:1 on white, canvas and accent-soft; using #2451d6.`

test('every contrast rule passes in both modes', () => {
  for (const mode of ['light', 'dark'] as const)
    for (const { fg, bg, min } of CONTRAST_RULES)
      for (const b of bg)
        assert.ok(contrastRatio(TOKENS[mode][fg], TOKENS[mode][b])! >= min, `${mode}: ${fg} on ${b} < ${min}`)
})

test('rules cover the spec: 29 pairs', () => {
  assert.equal(CONTRAST_RULES.reduce((n, r) => n + r.bg.length, 0), 29)
})

test('light and dark define the same tokens', () => {
  assert.deepEqual(Object.keys(TOKENS.dark).sort(), Object.keys(TOKENS.light).sort())
})

test('UI_MAP has the 16 spec rows and RADII the 3 radii', () => {
  assert.deepEqual(UI_MAP, {
    '--ui-primary': 'primary',
    '--ui-text-highlighted': 'ink',
    '--ui-text': 'ink',
    '--ui-text-toned': 'ink-2',
    '--ui-text-muted': 'muted',
    '--ui-text-dimmed': 'dim',
    '--ui-border': 'line',
    '--ui-border-muted': 'line',
    '--ui-border-accented': 'line-2',
    '--ui-bg': 'surface',
    '--ui-bg-muted': 'sunken',
    '--ui-bg-elevated': 'canvas',
    '--ui-bg-accented': 'line',
    '--ui-error': 'err',
    '--ui-success': 'ok',
    '--ui-warning': 'warn',
  })
  assert.deepEqual(RADII, { 'r-sm': '6px', 'r': '8px', 'r-lg': '12px' })
})

test('resolveTokens: defaults without options, no warning', () => {
  const warn = vi.fn()
  assert.deepEqual(resolveTokens(undefined, warn), TOKENS)
  assert.deepEqual(resolveTokens({ brandColor: '', accentColor: undefined }, warn), TOKENS)
  assert.equal(warn.mock.calls.length, 0)
})

test('resolveTokens: valid brand colour (trimmed) becomes light primary only', () => {
  const warn = vi.fn()
  const out = resolveTokens({ brandColor: '  #2B5FAD ' }, warn)
  assert.equal(out.light.primary, '#2B5FAD')
  assert.equal(out.dark.primary, '#f3f4f6')
  assert.equal(warn.mock.calls.length, 0)
})

test('resolveTokens: named or unreadable brand colour falls back and warns once', () => {
  for (const value of ['tomato', '#f5a623']) {
    const warn = vi.fn()
    const out = resolveTokens({ brandColor: value }, warn)
    assert.equal(out.light.primary, '#111827')
    assert.equal(warn.mock.calls.length, 1)
    assert.equal(warn.mock.calls[0]![0], BRAND_MSG(value))
  }
})

test('resolveTokens: accent that passes white but fails canvas falls back', () => {
  const warn = vi.fn()
  const out = resolveTokens({ accentColor: '#6b7280' }, warn)
  assert.equal(out.light.accent, '#2451d6')
  assert.equal(warn.mock.calls.length, 1)
  assert.equal(warn.mock.calls[0]![0], ACCENT_MSG('#6b7280'))
})

test('resolveTokens: valid accent applies to light accent only', () => {
  const warn = vi.fn()
  const out = resolveTokens({ accentColor: '#1d4ed8' }, warn)
  assert.equal(out.light.accent, '#1d4ed8')
  assert.equal(out.dark.accent, '#8eabff')
  assert.equal(out.light['accent-soft'], TOKENS.light['accent-soft'])
  assert.equal(warn.mock.calls.length, 0)
})

test('resolveTokens: does not mutate TOKENS', () => {
  resolveTokens({ brandColor: '#2B5FAD', accentColor: '#1d4ed8' }, () => {})
  assert.equal(TOKENS.light.primary, '#111827')
  assert.equal(TOKENS.light.accent, '#2451d6')
})

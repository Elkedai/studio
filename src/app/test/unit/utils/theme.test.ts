import { describe, it, expect } from 'vitest'
import { normalizeTheme, resolveColorMode } from '../../../src/utils/theme'

describe('theme (Elkedai fork: Licht / Donker / Systeem)', () => {
  it('keeps a known choice', () => {
    expect(normalizeTheme('light')).toBe('light')
    expect(normalizeTheme('dark')).toBe('dark')
    expect(normalizeTheme('system')).toBe('system')
  })

  it('falls back to system for a missing or unknown value', () => {
    for (const v of [undefined, null, '', 'blauw', 42, {}]) expect(normalizeTheme(v)).toBe('system')
  })

  it('resolves the colour mode, following the device for system', () => {
    expect(resolveColorMode('light', true)).toBe('light')
    expect(resolveColorMode('dark', false)).toBe('dark')
    expect(resolveColorMode('system', true)).toBe('dark')
    expect(resolveColorMode('system', false)).toBe('light')
  })
})

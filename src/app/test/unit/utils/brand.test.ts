import { describe, expect, it, vi } from 'vitest'
import { brandColorCss } from '../../../src/utils/brand'

describe('brandColorCss', () => {
  it('sets the primary colour for light mode', () => {
    expect(brandColorCss('#2b5fad', () => true)).toBe(':host, .light { --ui-primary: #2b5fad; }')
  })

  it('returns nothing for an invalid colour and warns', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(brandColorCss('nope', () => false)).toBe('')
    expect(warn).toHaveBeenCalledOnce()
    warn.mockRestore()
  })

  it('returns nothing when no colour is set', () => {
    expect(brandColorCss(undefined, () => true)).toBe('')
    expect(brandColorCss('', () => true)).toBe('')
  })

  it('rejects values that could break out of the declaration', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(brandColorCss('red; } * { display: none', () => true)).toBe('')
    warn.mockRestore()
  })
})

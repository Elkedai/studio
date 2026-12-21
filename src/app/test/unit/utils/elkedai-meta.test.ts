import { describe, it, expect } from 'vitest'
import { isElkedai } from '../../../src/utils/elkedai-meta'

describe('isElkedai', () => {
  it('is false for an empty, missing or null config', () => {
    expect(isElkedai({})).toBe(false)
    expect(isElkedai(undefined)).toBe(false)
    expect(isElkedai(null)).toBe(false)
  })

  it('is true for a config with keys', () => {
    expect(isElkedai({ nav: [] })).toBe(true)
  })
})

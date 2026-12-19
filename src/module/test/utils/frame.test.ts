import { describe, it, expect } from 'vitest'
import { isInsideFrame } from '../../src/runtime/utils/frame'

describe('isInsideFrame', () => {
  it('is false for the top window', () => {
    const win = {} as Window
    expect(isInsideFrame({ self: win, top: win })).toBe(false)
  })

  it('is true in an iframe, such as the device preview', () => {
    expect(isInsideFrame({ self: {} as Window, top: {} as Window })).toBe(true)
  })
})

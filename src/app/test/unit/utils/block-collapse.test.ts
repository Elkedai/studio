import { describe, expect, it } from 'vitest'
import { selectionInBlock } from '../../../src/utils/block-collapse'

// A block node at pos 10 with nodeSize 20 covers 10..30; its content runs 11..29.
describe('selectionInBlock', () => {
  it('is true for a cursor or range inside the block content', () => {
    expect(selectionInBlock({ from: 15, to: 15 }, 10, 20)).toBe(true)
    expect(selectionInBlock({ from: 11, to: 29 }, 10, 20)).toBe(true)
  })

  it('is false before, after, or on the block boundary itself', () => {
    expect(selectionInBlock({ from: 5, to: 5 }, 10, 20)).toBe(false)
    expect(selectionInBlock({ from: 31, to: 31 }, 10, 20)).toBe(false)
    expect(selectionInBlock({ from: 10, to: 10 }, 10, 20)).toBe(false)
    expect(selectionInBlock({ from: 30, to: 30 }, 10, 20)).toBe(false)
  })

  it('is false for a selection that spans the whole block (select all)', () => {
    expect(selectionInBlock({ from: 0, to: 100 }, 10, 20)).toBe(false)
  })

  it('is false without a position (node being removed)', () => {
    expect(selectionInBlock({ from: 15, to: 15 }, undefined, 20)).toBe(false)
  })
})

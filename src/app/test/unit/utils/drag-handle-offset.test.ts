import { describe, it, expect } from 'vitest'
import { dragHandleOffset } from '../../../src/utils/tiptap/drag-handle'

const floating = { width: 24, height: 32 }

describe('dragHandleOffset', () => {
  it('puts the handle on the grip column inside a block card', () => {
    // left-start: the handle's right edge sits at reference.left - mainAxis = card.left + 5 + 24.
    expect(dragHandleOffset(true, { reference: { height: 46 }, floating })).toEqual({ mainAxis: -29, alignmentAxis: 7 })
  })

  it('keeps the default next to text: 8px left, top-aligned on tall nodes, centred on short ones', () => {
    expect(dragHandleOffset(false, { reference: { height: 120 }, floating })).toEqual({ mainAxis: 8, alignmentAxis: 0 })
    expect(dragHandleOffset(false, { reference: { height: 24 }, floating })).toEqual({ mainAxis: 8, alignmentAxis: -4 })
  })
})

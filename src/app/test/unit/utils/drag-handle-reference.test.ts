import { describe, it, expect } from 'vitest'
import { nodeReference } from '../../../src/utils/tiptap/drag-handle-reference'

const rect = { left: 296, top: 140, width: 371, height: 230 } as DOMRect
const element = { getBoundingClientRect: () => rect }
const view = (dom: unknown) => ({ nodeDOM: (pos: number) => (pos === 5 ? dom : null) })

describe('nodeReference', () => {
  it('measures the DOM of the node at the handle position', () => {
    expect(nodeReference(view(element), 5, el => el === element)?.getBoundingClientRect()).toBe(rect)
  })

  it('returns null without a position or without an element there', () => {
    expect(nodeReference(view(element), null, () => true)).toBeNull()
    expect(nodeReference(view(element), 7, el => el === element)).toBeNull()
    expect(nodeReference(view({ nodeType: 3 }), 5, () => false)).toBeNull()
  })
})

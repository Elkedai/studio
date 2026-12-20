import { describe, it, expect, vi } from 'vitest'
import { FRAME_LABELS_EVENT, fieldAttrsFor, labelPage, labelsActive, notifyPreviewFrame, rootAttrsFor } from '../../src/runtime/utils/labels-activation'

const page = {
  id: 'content/pages/a.md',
  title: 'A',
  body: { type: 'minimark', value: [['p', {}, 'Hallo']], toc: {} },
}

describe('labelsActive', () => {
  it('is false for an empty window', () => expect(labelsActive({})).toBe(false))
  it('is true with the host flag', () => expect(labelsActive({ __nuxtStudioLabels: true })).toBe(true))
  it('is true inside the preview iframe', () => {
    expect(labelsActive({ frameElement: { hasAttribute: n => n === 'data-studio-preview' } })).toBe(true)
  })
  it('is false in another frame', () => {
    expect(labelsActive({ frameElement: { hasAttribute: () => false } })).toBe(false)
  })
  it('is false when frameElement access throws', () => {
    const win = {
      get frameElement(): never {
        throw new Error('cross-origin')
      },
    }
    expect(labelsActive(win)).toBe(false)
  })
})

describe('label helpers', () => {
  it('leave everything alone when inactive', () => {
    expect(labelPage(false, page)).toBe(page)
    expect(labelPage(false, null)).toBeNull()
    expect(rootAttrsFor(false, page)).toEqual({})
    expect(fieldAttrsFor(false, 'title')).toEqual({})
  })
  it('label when active without touching the input', () => {
    const labelled = labelPage(true, page)!
    expect(labelled).not.toBe(page)
    expect(labelled.title).toBe('A')
    expect(JSON.stringify(labelled.body)).toContain('data-studio-node')
    expect(JSON.stringify(page.body)).not.toContain('data-studio-node')
    expect(rootAttrsFor(true, page)).toEqual({ 'data-studio-file': 'content/pages/a.md' })
    expect(fieldAttrsFor(true, 'slot:title')).toEqual({ 'data-studio-field': 'slot:title' })
  })
})

describe('notifyPreviewFrame', () => {
  const frameWindow = (hasAttribute: (name: string) => boolean) => {
    const dispatchEvent = vi.fn()
    return { dispatchEvent, win: { frameElement: { hasAttribute, dispatchEvent } } }
  }
  it('tells the device preview iframe element that its labels are on', () => {
    const { dispatchEvent, win } = frameWindow(n => n === 'data-studio-preview')
    expect(notifyPreviewFrame(win)).toBe(true)
    expect(dispatchEvent).toHaveBeenCalledOnce()
    expect(dispatchEvent.mock.calls[0]![0].type).toBe(FRAME_LABELS_EVENT)
  })
  it('does nothing in another frame or the top window', () => {
    const { dispatchEvent, win } = frameWindow(() => false)
    expect(notifyPreviewFrame(win)).toBe(false)
    expect(dispatchEvent).not.toHaveBeenCalled()
    expect(notifyPreviewFrame({})).toBe(false)
  })
  it('does nothing when frameElement access throws', () => {
    const win = {
      get frameElement(): never {
        throw new Error('cross-origin')
      },
    }
    expect(notifyPreviewFrame(win)).toBe(false)
  })
})

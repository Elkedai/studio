import { describe, it, expect } from 'vitest'
import { previewDocument } from '../../src/runtime/utils/preview-document'

const top = { name: 'top' } as unknown as Document
const framed = { name: 'iframe', body: {} } as unknown as Document
const studio = (iframe: unknown) => ({ shadowRoot: { querySelector: () => iframe } })
const host = (element: unknown) => ({ querySelector: () => element }) as unknown as Document

describe('previewDocument', () => {
  it('is the site itself without a device preview', () => {
    expect(previewDocument(host(null), top)).toBe(top)
    expect(previewDocument(host(studio(null)), top)).toBe(top)
  })

  it('is the preview iframe\'s page once it has loaded', () => {
    expect(previewDocument(host(studio({ contentDocument: framed })), top)).toBe(framed)
  })

  it('stays on the site while the iframe has no page yet', () => {
    expect(previewDocument(host(studio({ contentDocument: { body: null } })), top)).toBe(top)
  })
})

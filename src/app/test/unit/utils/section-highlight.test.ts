import { describe, expect, it } from 'vitest'
import { keepsSectionHighlight, sectionCount, sectionIndex, sectionLabel } from '../../../src/utils/section-highlight'

type TestNode = { type: { name: string }, attrs: Record<string, unknown>, childCount: number }

function node(name: string, attrs: Record<string, unknown> = {}, childCount = 1): TestNode {
  return { type: { name }, attrs, childCount }
}

function doc(...children: TestNode[]) {
  return { childCount: children.length, child: (i: number) => children[i]! }
}

describe('sectionIndex', () => {
  it('subtracts a leading frontmatter node', () => {
    expect(sectionIndex(doc(node('frontmatter'), node('paragraph'), node('element')), 2)).toBe(1)
  })

  it('returns null for the frontmatter node itself', () => {
    expect(sectionIndex(doc(node('frontmatter'), node('paragraph')), 0)).toBeNull()
  })

  it('returns null when out of range', () => {
    expect(sectionIndex(doc(node('frontmatter'), node('paragraph')), 2)).toBeNull()
    expect(sectionIndex(doc(node('paragraph')), -1)).toBeNull()
  })

  it('keeps the index when there is no frontmatter', () => {
    expect(sectionIndex(doc(node('paragraph'), node('element')), 1)).toBe(1)
  })
})

describe('sectionCount', () => {
  it('drops a leading frontmatter and a trailing empty paragraph', () => {
    expect(sectionCount(doc(node('frontmatter'), node('element'), node('paragraph', {}, 0)))).toBe(1)
  })

  it('keeps a trailing paragraph with content', () => {
    expect(sectionCount(doc(node('frontmatter'), node('element'), node('paragraph', {}, 1)))).toBe(2)
  })

  it('counts every node without frontmatter', () => {
    expect(sectionCount(doc(node('element'), node('element')))).toBe(2)
  })
})

describe('sectionLabel', () => {
  it('uses the component name for elements', () => {
    expect(sectionLabel(node('element', { tag: 'hero' }))).toBe('Hero')
    expect(sectionLabel(node('element', { tag: 'text-section' }))).toBe('Text Section')
    expect(sectionLabel(node('element', { tag: 'u-button' }))).toBe('Button')
  })

  it('names plain markdown nodes in Dutch', () => {
    expect(sectionLabel(node('paragraph'))).toBe('Tekst')
    expect(sectionLabel(node('heading'))).toBe('Kop')
    expect(sectionLabel(node('bulletList'))).toBe('Lijst')
    expect(sectionLabel(node('orderedList'))).toBe('Lijst')
    expect(sectionLabel(node('image'))).toBe('Afbeelding')
  })

  it('falls back to Blok', () => {
    expect(sectionLabel(node('codeBlock'))).toBe('Blok')
  })
})

describe('keepsSectionHighlight', () => {
  const el = (selector?: string) => ({ matches: (s: string) => selector !== undefined && s.split(',').map(x => x.trim()).includes(selector) })
  const editor = el()

  it('keeps it for a click in the editor (the cursor moves the outline itself)', () => {
    expect(keepsSectionHighlight([el(), editor, el()], editor)).toBe(true)
  })

  it('keeps it for a click in a Studio popover or menu (block properties)', () => {
    expect(keepsSectionHighlight([el(), el('[data-reka-popper-content-wrapper]'), el()], editor)).toBe(true)
    expect(keepsSectionHighlight([el('[role="menu"]')], editor)).toBe(true)
  })

  it('clears it for a click elsewhere: empty panel space, the top bar, the site', () => {
    expect(keepsSectionHighlight([el(), el(), { notAnElement: true }], editor)).toBe(false)
  })
})

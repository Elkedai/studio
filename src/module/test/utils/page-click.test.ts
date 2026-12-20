import { describe, it, expect } from 'vitest'
import { resolvePageTarget, resolvePageElements, describePageTarget, readableTextOn, rectInTopWindow, textFingerprint, type PageElement } from '../../src/runtime/utils/page-click'
import type { ComponentMeta } from 'nuxt-studio/app'

/** Fake element tree: `el('div', { 'data-studio-node': '0' }, parent)`. */
function el(tagName: string, attrs: Record<string, string> = {}, parentElement: PageElement | null = null): PageElement {
  return { tagName: tagName.toUpperCase(), getAttribute: (name: string) => attrs[name] ?? null, parentElement }
}

const body = el('body')
const root = el('div', { 'data-studio-file': 'pages/index.md' }, body)

describe('resolvePageTarget', () => {
  it('text in the Hero title → slot field and the path of the component', () => {
    const hero = el('section', { 'data-studio-node': '0' }, root)
    const text = el('div', {}, hero)
    const h1 = el('h1', { 'data-studio-field': 'slot:title' }, text)
    expect(resolvePageTarget(h1)).toEqual({ fileId: 'pages/index.md', path: [0], field: 'slot:title' })
  })

  it('the Hero image → image field', () => {
    const hero = el('section', { 'data-studio-node': '0' }, root)
    const media = el('div', { 'data-studio-field': 'image' }, hero)
    const img = el('img', {}, el('picture', {}, media))
    expect(resolvePageTarget(img)).toEqual({ fileId: 'pages/index.md', path: [0], field: 'image' })
  })

  it('a link inside a labelled paragraph → link set, path of the paragraph', () => {
    const p = el('p', { 'data-studio-node': '3' }, root)
    const a = el('a', { href: '/over-ons' }, p)
    const strong = el('strong', {}, a)
    expect(resolvePageTarget(strong)).toEqual({ fileId: 'pages/index.md', path: [3], link: '/over-ons' })
  })

  it('the self-anchor of a heading is not a link: the heading text', () => {
    const h2 = el('h2', { 'id': 'wat-is-er-nieuw', 'data-studio-node': '1' }, root)
    const a = el('a', { href: '#wat-is-er-nieuw' }, h2)
    expect(resolvePageTarget(a)).toEqual({ fileId: 'pages/index.md', path: [1] })
    expect(resolvePageElements(a)?.link).toBeUndefined()
  })

  it('other anchors stay links: to another heading, or a #hash link in a paragraph', () => {
    const h3 = el('h3', { 'id': 'een', 'data-studio-node': '2' }, root)
    expect(resolvePageTarget(el('a', { href: '#twee' }, h3))).toEqual({ fileId: 'pages/index.md', path: [2], link: '#twee' })
    const p = el('p', { 'id': 'een', 'data-studio-node': '3' }, root)
    expect(resolvePageTarget(el('a', { href: '#een' }, p))).toEqual({ fileId: 'pages/index.md', path: [3], link: '#een' })
  })

  it('the Hero call to action → field and link', () => {
    const hero = el('section', { 'data-studio-node': '0' }, root)
    const a = el('a', { 'href': '/contact', 'data-studio-field': 'ctaLabel' }, hero)
    expect(resolvePageTarget(a)).toEqual({ fileId: 'pages/index.md', path: [0], field: 'ctaLabel', link: '/contact' })
  })

  it('a field above the nearest node belongs to another level: ignored', () => {
    const hero = el('section', { 'data-studio-node': '0' }, root)
    const slot = el('div', { 'data-studio-field': 'slot:default' }, hero)
    const p = el('p', { 'data-studio-node': '0.1.0' }, slot)
    expect(resolvePageTarget(p)).toEqual({ fileId: 'pages/index.md', path: [0, 1, 0] })
  })

  it('outside a renderer (header, footer) → null', () => {
    const header = el('header', {}, body)
    const a = el('a', { href: '/' }, el('nav', {}, header))
    expect(resolvePageTarget(a)).toBeNull()
  })

  it('inside the renderer but above every node → null', () => {
    expect(resolvePageTarget(el('span', {}, root))).toBeNull()
  })

  it('form fields and buttons in a form → null', () => {
    const block = el('div', { 'data-studio-node': '4' }, root)
    const form = el('form', {}, block)
    for (const tag of ['input', 'textarea', 'select', 'label']) {
      expect(resolvePageTarget(el(tag, {}, form))).toBeNull()
    }
    expect(resolvePageTarget(el('span', {}, el('label', {}, form)))).toBeNull()
    expect(resolvePageTarget(el('span', {}, el('button', { type: 'submit' }, form)))).toBeNull()
  })

  it('links inside a form keep working (error summary) → null', () => {
    const block = el('div', { 'data-studio-node': '4' }, root)
    const form = el('form', {}, block)
    const summary = el('div', { role: 'alert' }, form)
    expect(resolvePageTarget(el('a', { href: '#field-email' }, el('li', {}, summary)))).toBeNull()
    expect(resolvePageTarget(el('span', {}, el('a', { href: '/privacy' }, el('p', {}, form))))).toBeNull()
  })

  it('a non-control element inside a form selects the form block', () => {
    const block = el('div', { 'data-studio-node': '4' }, root)
    const form = el('form', {}, block)
    expect(resolvePageTarget(el('p', {}, form))).toEqual({ fileId: 'pages/index.md', path: [4] })
  })

  it('a button outside a form is taken', () => {
    const block = el('div', { 'data-studio-node': '5' }, root)
    expect(resolvePageTarget(el('span', {}, el('button', {}, block)))).toEqual({ fileId: 'pages/index.md', path: [5] })
  })

  it('native media and disclosure controls and editable regions → null', () => {
    const block = el('div', { 'data-studio-node': '6' }, root)
    expect(resolvePageTarget(el('video', {}, block))).toBeNull()
    expect(resolvePageTarget(el('audio', {}, block))).toBeNull()
    expect(resolvePageTarget(el('span', {}, el('summary', {}, el('details', {}, block))))).toBeNull()
    expect(resolvePageTarget(el('span', {}, el('div', { contenteditable: 'true' }, block)))).toBeNull()
    expect(resolvePageTarget(el('span', {}, el('div', { contenteditable: '' }, block)))).toBeNull()
    expect(resolvePageTarget(el('span', {}, el('div', { contenteditable: 'false' }, block)))).toEqual({ fileId: 'pages/index.md', path: [6] })
  })

  it('exposes the elements that supplied path, field and link', () => {
    const block = el('div', { 'data-studio-node': '1' }, root)
    const field = el('div', { 'data-studio-field': 'slot:default' }, block)
    const broken = el('p', { 'data-studio-node': 'x.1' }, field)
    const a = el('a', { href: '/x' }, broken)
    const found = resolvePageElements(a)!
    expect(found.target).toEqual({ fileId: 'pages/index.md', path: [1], field: 'slot:default', link: '/x' })
    expect(found.node).toBe(block)
    expect(found.field).toBe(field)
    expect(found.link).toBe(a)
  })

  it('an element in a Cards container without own field → only the container path', () => {
    const cards = el('div', { 'data-studio-node': '2' }, root)
    const gap = el('div', {}, cards)
    expect(resolvePageTarget(gap)).toEqual({ fileId: 'pages/index.md', path: [2] })
  })

  it('an unparsable node label is skipped, never invented', () => {
    const block = el('div', { 'data-studio-node': '1' }, root)
    const broken = el('p', { 'data-studio-node': 'x.1' }, block)
    expect(resolvePageTarget(el('span', {}, broken))).toEqual({ fileId: 'pages/index.md', path: [1] })
  })

  it('accepts lowercase tag names (XML documents)', () => {
    const p = el('p', { 'data-studio-node': '0' }, root)
    expect(resolvePageTarget({ ...el('a', { href: '#x' }, p), tagName: 'a' })).toEqual({ fileId: 'pages/index.md', path: [0], link: '#x' })
  })
})

const meta = (name: string, studio: Record<string, unknown>) => ({ name, path: '', meta: { props: [], slots: [], events: [], studio } }) as unknown as ComponentMeta
const components = [
  meta('hero', { label: 'Hero', props: { ctaLabel: { label: 'Knoptekst' }, image: { label: 'Afbeelding' } }, slots: { title: { label: 'Titel' } } }),
  meta('card', { label: 'Kaart', props: { title: { label: 'Titel' } } }),
]
const stored = {
  type: 'minimark',
  value: [
    ['hero', { ctaLabel: 'Go' }, ['template', { name: 'title' }, 'Welkom'], ['template', { name: 'default' }, ['p', {}, 'Intro']]],
    ['h2', {}, 'Kop'],
    ['cards', {}, ['card', { title: 'A' }], ['card', { title: 'B' }]],
  ],
}

describe('describePageTarget', () => {
  it('block label with field label', () => {
    expect(describePageTarget(stored, [0], 'slot:title', components, 'h1')).toBe('Hero · Titel')
    expect(describePageTarget(stored, [0], 'ctaLabel', components, 'a')).toBe('Hero · Knoptekst')
  })

  it('numbers repeated blocks of the same component', () => {
    expect(describePageTarget(stored, [2, 1], 'title', components, 'h3')).toBe('Kaart 2 · Titel')
    expect(describePageTarget(stored, [2, 0], undefined, components, 'article')).toBe('Kaart 1')
  })

  it('prose inside a block names both', () => {
    expect(describePageTarget(stored, [0, 1, 0], undefined, components, 'p')).toBe('Hero · Alinea')
  })

  it('plain prose and components without meta', () => {
    expect(describePageTarget(stored, [1], undefined, components, 'h2')).toBe('Kop')
    expect(describePageTarget(stored, [2], undefined, components, 'div')).toBe('Cards')
  })

  it('falls back to a readable tag name without a stored body', () => {
    expect(describePageTarget(undefined, [5], undefined, components, 'P')).toBe('Alinea')
    // No technical field names in the fallback: only the element's name.
    expect(describePageTarget(stored, [9, 9], 'slot:title', components, 'section')).toBe('Sectie')
    expect(describePageTarget(undefined, [0], 'image', components, 'DIV')).toBe('Blok')
  })
})

describe('readableTextOn', () => {
  it('picks black or white text by contrast (≥ 4.5:1)', () => {
    expect(readableTextOn('#111827')).toBe('#ffffff')
    expect(readableTextOn('#fde047')).toBe('#000000')
    expect(readableTextOn('#fff')).toBe('#000000')
    expect(readableTextOn('rgb(0, 0, 128)')).toBe('#ffffff')
    expect(readableTextOn('rgba(255, 255, 0, 1)')).toBe('#000000')
  })

  it('mid tones: the better of the two', () => {
    // #767676 is the classic 4.5:1-on-white grey: white text wins narrowly, black ~4.7:1 wins.
    expect(readableTextOn('#767676')).toBe('#000000')
    expect(readableTextOn('#0f766e')).toBe('#ffffff')
  })

  it('unparsable colour → white (default dark highlight)', () => {
    expect(readableTextOn('rebeccapurple')).toBe('#ffffff')
  })
})

describe('rectInTopWindow', () => {
  const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height })
  const top = { name: 'top' }

  it('the page itself: the element rect as is', () => {
    const element = { getBoundingClientRect: () => rect(10, 20, 30, 40), ownerDocument: { defaultView: top } }
    expect(rectInTopWindow(element as unknown as Element, top as unknown as Window)).toEqual({ x: 10, y: 20, width: 30, height: 40 })
  })

  it('inside a scaled iframe: frame offset plus scaled rect', () => {
    const frameView = { innerWidth: 400, frameElement: { getBoundingClientRect: () => rect(300, 100, 200, 500) } }
    const element = { getBoundingClientRect: () => rect(40, 60, 100, 20), ownerDocument: { defaultView: frameView } }
    expect(rectInTopWindow(element as unknown as Element, top as unknown as Window)).toEqual({ x: 320, y: 130, width: 50, height: 10 })
  })
})

describe('textFingerprint', () => {
  it('is the trimmed text of the element', () => {
    expect(textFingerprint({ textContent: '\n  Welkom op onze website \n' })).toBe('Welkom op onze website')
  })

  it('is absent without an element or text', () => {
    expect(textFingerprint(undefined)).toBeUndefined()
    expect(textFingerprint({ textContent: null })).toBeUndefined()
    expect(textFingerprint({ textContent: '   ' })).toBeUndefined()
  })
})

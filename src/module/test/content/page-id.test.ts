import { describe, expect, it } from 'vitest'
import { PAGE_ID_PATTERN, newPageId, pageIdOf, parsePageRef, resolveLink, toPageRef } from '../../src/runtime/content/shared/page-id'
import { layout } from './fixture'

const file = (fsPath: string, id: string | null, body = '') => ({ fsPath, text: `---\ntitle: x\n${id ? `pageId: ${id}\n` : ''}---\n${body}\n` })

describe('page ids and refs', () => {
  it('newPageId matches the pattern and is unique', () => {
    const ids = new Set<string>()
    for (let i = 0; i < 100; i++) {
      const id = newPageId()
      expect(id).toMatch(PAGE_ID_PATTERN)
      ids.add(id)
    }
    expect(ids.size).toBe(100)
  })

  it('toPageRef builds a ref with optional suffix', () => {
    expect(toPageRef('p_abcdefghij')).toBe('/_p/p_abcdefghij')
    expect(toPageRef('p_abcdefghij', '#form')).toBe('/_p/p_abcdefghij#form')
  })

  it('parsePageRef splits id and suffix', () => {
    expect(parsePageRef('/_p/p_abcdefghij')).toEqual({ pageId: 'p_abcdefghij', suffix: '' })
    expect(parsePageRef('/_p/p_abcdefghij#form')).toEqual({ pageId: 'p_abcdefghij', suffix: '#form' })
    expect(parsePageRef('/_p/p_abcdefghij?a=1#b')).toEqual({ pageId: 'p_abcdefghij', suffix: '?a=1#b' })
    expect(parsePageRef('/_p/bad')).toBeNull()
    expect(parsePageRef('/_p/p_abcdefghij/x')).toBeNull()
    expect(parsePageRef('/contact')).toBeNull()
    expect(parsePageRef('https://x.nl/_p/p_abcdefghij')).toBeNull()
  })

  it('resolveLink swaps known ids and leaves the rest', () => {
    const map = new Map([['p_abcdefghij', '/contact'], ['p_homehomeho', '/']])
    expect(resolveLink('/_p/p_abcdefghij', map)).toBe('/contact')
    expect(resolveLink('/_p/p_abcdefghij#form', map)).toBe('/contact#form')
    expect(resolveLink('/_p/p_abcdefghij?x=1', map)).toBe('/contact?x=1')
    expect(resolveLink('/_p/p_homehomeho#x', map)).toBe('/#x')
    for (const same of ['/_p/p_zzzzzzzzzz', 'https://x.nl', '#top', 'mailto:a@b.nl', 'tel:0612345678', '/blog']) {
      expect(resolveLink(same, map)).toBe(same)
    }
  })

  it('pageIdOf reads the frontmatter id of pages and posts only', () => {
    const p = (f: { fsPath: string, text: string }) => pageIdOf(layout, f)
    expect(p(file('collections/pages/nl/a.md', 'p_aaaaaaaaaa'))).toBe('p_aaaaaaaaaa')
    expect(p({ fsPath: 'blog/b.md', text: '---\npageId: "p_bbbbbbbbbb"\n---\n' })).toBe('p_bbbbbbbbbb')
    expect(p({ fsPath: 'collections/pages/nl/c.md', text: '---\npageId: \'bad id\'\n---\n' })).toBe('bad id')
    expect(p(file('collections/pages/nl/d.md', null))).toBeNull()
    expect(p({ fsPath: 'collections/pages/nl/e.md', text: 'no frontmatter\npageId: p_aaaaaaaaaa\n' })).toBeNull()
    expect(p(file('blog/sub/f.md', 'p_aaaaaaaaaa'))).toBeNull()
    expect(p(file('forms/g.md', 'p_aaaaaaaaaa'))).toBeNull()
  })
})

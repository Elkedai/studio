import { describe, it, expect } from 'vitest'
import { describeLink, parsePageRef, searchPages, toPageRef, isTypedUrl, pageOptionsFrom, linkInsertText, linkOpenTarget } from '../../../src/utils/page-links'
import type { PageOption } from '../../../src/utils/page-links'

const home: PageOption = { pageId: 'p_home000000', title: 'Home', path: '/' }
const contact: PageOption = { pageId: 'p_contact000', title: 'Contact', path: '/contact' }
const team: PageOption = { pageId: 'p_team000000', title: 'Ons team', path: '/over-ons/team' }
const about: PageOption = { pageId: 'p_about00000', title: 'Over ons', path: '/over-ons' }
const enquete: PageOption = { pageId: 'p_enquete000', title: 'Enquête', path: '/enquete' }
const pages = [home, contact, team, about, enquete]

describe('parsePageRef / toPageRef', () => {
  it('round-trips with and without suffix', () => {
    expect(parsePageRef('/_p/p_contact000')).toEqual({ pageId: 'p_contact000', suffix: '' })
    expect(parsePageRef('/_p/p_contact000#formulier')).toEqual({ pageId: 'p_contact000', suffix: '#formulier' })
    expect(parsePageRef('/_p/p_contact000?x=1#a')).toEqual({ pageId: 'p_contact000', suffix: '?x=1#a' })
    expect(toPageRef('p_contact000')).toBe('/_p/p_contact000')
    expect(toPageRef('p_contact000', '#formulier')).toBe('/_p/p_contact000#formulier')
  })

  it('rejects non-refs and bad ids', () => {
    expect(parsePageRef('/contact')).toBeNull()
    expect(parsePageRef('/_p/P_CONTACT000')).toBeNull()
    expect(parsePageRef('/_p/p_short')).toBeNull()
  })
})

describe('describeLink', () => {
  it('describes a known page with its suffix', () => {
    expect(describeLink('/_p/p_contact000#formulier', pages)).toEqual({ kind: 'page', page: contact, suffix: '#formulier' })
    expect(describeLink('/_p/p_contact000', pages)).toEqual({ kind: 'page', page: contact, suffix: '' })
  })

  it('reports a missing page', () => {
    expect(describeLink('/_p/p_gone000000?x=1', pages)).toEqual({ kind: 'missing', pageId: 'p_gone000000' })
  })

  it('passes external and plain links through as url', () => {
    expect(describeLink('https://example.com/a', pages)).toEqual({ kind: 'url', url: 'https://example.com/a' })
    expect(describeLink('/contact', pages)).toEqual({ kind: 'url', url: '/contact' })
    expect(describeLink('mailto:a@b.nl', pages)).toEqual({ kind: 'url', url: 'mailto:a@b.nl' })
  })

  it('is empty for empty, whitespace or undefined', () => {
    expect(describeLink('', pages)).toEqual({ kind: 'empty' })
    expect(describeLink('   ', pages)).toEqual({ kind: 'empty' })
    expect(describeLink(undefined as unknown as string, pages)).toEqual({ kind: 'empty' })
  })
})

describe('searchPages', () => {
  it('empty query: first pages sorted by title', () => {
    expect(searchPages('', pages).map(p => p.title)).toEqual(['Contact', 'Enquête', 'Home', 'Ons team', 'Over ons'])
    expect(searchPages('  ', pages, 2).map(p => p.title)).toEqual(['Contact', 'Enquête'])
  })

  it('is case- and accent-insensitive', () => {
    expect(searchPages('CONTACT', pages)).toEqual([contact])
    expect(searchPages('enquete', pages)).toEqual([enquete])
  })

  it('matches on path', () => {
    expect(searchPages('/over-ons/team', pages)).toEqual([team])
  })

  it('puts title matches before path-only matches, stable', () => {
    const extra: PageOption = { pageId: 'p_extra00000', title: 'Medewerkers', path: '/team-overzicht' }
    const list = [extra, team, contact]
    expect(searchPages('team', list)).toEqual([team, extra])
    expect(searchPages('ons', pages)).toEqual([team, about])
  })

  it('limits the result', () => {
    expect(searchPages('o', pages, 2)).toHaveLength(2)
  })
})

describe('isTypedUrl', () => {
  it('accepts urls, anchors, absolute paths and mail/tel', () => {
    for (const v of ['http://a.nl', 'https://a.nl', 'mailto:a@b.nl', 'tel:+31', '#top', '/contact']) expect(isTypedUrl(v)).toBe(true)
  })

  it('rejects plain search text', () => {
    for (const v of ['contact', '', 'www.a.nl']) expect(isTypedUrl(v)).toBe(false)
  })
})

describe('pageOptionsFrom', () => {
  const collectionOf = (fsPath: string) => fsPath.startsWith('pages/') ? 'pages' : fsPath.startsWith('blog/') ? 'posts' : 'forms'
  const item = (fsPath: string, extra: Record<string, unknown>) => ({ fsPath, ...extra })

  it('keeps pages and posts with a pageId, merges drafts', () => {
    const db = [
      item('pages/contact.md', { pageId: 'p_contact000', title: 'Contact', path: '/contact' }),
      item('pages/old.md', { pageId: 'p_old0000000', title: 'Oud', path: '/old' }),
      item('pages/noid.md', { title: 'Geen id', path: '/noid' }),
      item('forms/x.yml', { pageId: 'p_form000000', title: 'Form', path: '/x' }),
      item('blog/post.md', { pageId: 'p_post000000', title: 'Post', path: '/blog/post' }),
    ]
    const drafts = [
      { fsPath: 'pages/old.md', status: 'deleted' },
      { fsPath: 'pages/contact.md', status: 'updated', modified: item('pages/contact.md', { pageId: 'p_contact000', title: 'Contact ons', path: '/contact' }) },
      { fsPath: 'pages/new.md', status: 'created', modified: item('pages/new.md', { pageId: 'p_new0000000', title: 'Nieuw', path: '/new' }) },
    ]
    expect(pageOptionsFrom(db, drafts, collectionOf)).toEqual([
      { pageId: 'p_contact000', title: 'Contact ons', path: '/contact' },
      { pageId: 'p_post000000', title: 'Post', path: '/blog/post' },
      { pageId: 'p_new0000000', title: 'Nieuw', path: '/new' },
    ])
  })

  it('falls back to the path when there is no title', () => {
    expect(pageOptionsFrom([item('pages/a.md', { pageId: 'p_a000000000', path: '/a' })], [], collectionOf))
      .toEqual([{ pageId: 'p_a000000000', title: '/a', path: '/a' }])
  })
})

describe('linkInsertText', () => {
  it('uses the page title for an internal link', () => {
    expect(linkInsertText('/_p/p_contact000#formulier', pages)).toBe('Contact')
  })
  it('uses the typed URL as-is', () => {
    expect(linkInsertText('https://example.com', pages)).toBe('https://example.com')
  })
  it('never exposes a ref for a missing page', () => {
    expect(linkInsertText('/_p/p_gone000000', pages)).toBe('')
  })
})

describe('linkOpenTarget', () => {
  it('resolves an internal link to the current path with suffix', () => {
    expect(linkOpenTarget('/_p/p_contact000#formulier', pages)).toBe('/contact#formulier')
  })
  it('returns a typed URL unchanged', () => {
    expect(linkOpenTarget('https://example.com', pages)).toBe('https://example.com')
  })
  it('returns null for a missing page or empty value', () => {
    expect(linkOpenTarget('/_p/p_gone000000', pages)).toBeNull()
    expect(linkOpenTarget('', pages)).toBeNull()
  })
})

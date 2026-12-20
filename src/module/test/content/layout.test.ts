import { describe, expect, it } from 'vitest'
import { collectionBase, collectionForPath, collectionNames, contentNavItems, defineSiteContent, pagesRoot, routeFromContentPath, treeFile } from '../../src/runtime/content/shared/layout'
import { layout } from './fixture'

const base = { locale: 'nl', collections: [{ name: 'pages', label: 'Pagina\'s' }] }

describe('defineSiteContent', () => {
  it('fills defaults and freezes', () => {
    const l = defineSiteContent(base)
    expect(l.flat).toEqual([])
    expect(l.menus).toEqual([])
    expect(Object.isFrozen(l)).toBe(true)
    expect(Object.isFrozen(l.collections[0])).toBe(true)
  })
  it('throws on invalid input', () => {
    expect(() => defineSiteContent({ locale: 'nl', collections: [{ name: 'diensten', label: 'D' }] })).toThrow(/pages/)
    expect(() => defineSiteContent({ ...base, collections: [...base.collections, { name: 'pages', label: 'x' }] })).toThrow(/pages/)
    expect(() => defineSiteContent({ ...base, collections: [...base.collections, { name: 'Bad Name', label: 'x' }] })).toThrow(/Bad Name/)
    expect(() => defineSiteContent({ ...base, menus: [{ handle: 'main', label: 'a' }, { handle: 'main', label: 'b' }] })).toThrow(/main/)
    expect(() => defineSiteContent({ ...base, flat: [{ collection: 'posts', dir: '../x', url: '/x' }] })).toThrow(/\.\./)
    expect(() => defineSiteContent({ ...base, flat: [{ collection: 'posts', dir: '/x', url: '/x' }] })).toThrow(/\/x/)
    expect(() => defineSiteContent({ ...base, locale: '' })).toThrow(/locale/)
  })
})

describe('paths', () => {
  it('folders and order files', () => {
    expect(collectionNames(layout)).toEqual(['pages', 'diensten', 'portfolio', 'team'])
    expect(pagesRoot(layout)).toBe('collections/pages/nl/')
    expect(pagesRoot(layout, 'team', 'en')).toBe('collections/team/en/')
    expect(treeFile(layout, 'diensten')).toBe('trees/collections/nl/diensten.yaml')
    expect(collectionBase('pages')).toBe('/')
    expect(collectionBase('diensten')).toBe('/diensten')
  })

  it('routeFromContentPath maps content files to routes', () => {
    const r = (p: string) => routeFromContentPath(layout, p)
    expect(r('collections/pages/nl/index.md')).toBe('/')
    expect(r('collections/pages/nl/werkwijze.md')).toBe('/werkwijze')
    expect(r('collections/pages/nl/over-ons/index.md')).toBe('/over-ons')
    expect(r('collections/pages/nl/over-ons/team.md')).toBe('/over-ons/team')
    expect(r('collections/diensten/nl/video.md')).toBe('/diensten/video')
    expect(r('collections/team/en/gerard.md')).toBe('/en/team/gerard')
    expect(r('collections/pages/en/index.md')).toBe('/en')
    expect(r('collections/onbekend/nl/x.md')).toBeNull()
    expect(r('taxonomies/faq/nl/hoe-gaat-betalen.md')).toBe('/faq/hoe-gaat-betalen')
    expect(r('blog/x.md')).toBe('/blog/x')
    expect(r('blog/sub/x.md')).toBeNull()
    expect(r('forms/contact.yml')).toBeNull()
    expect(r('collections/pages/nl/x.yml')).toBeNull()
  })

  it('collectionForPath: entries of the other collections, everything else from pages', () => {
    const c = (p: string) => collectionForPath(layout, p)
    expect(c('/diensten/video')).toBe('diensten')
    expect(c('/diensten')).toBe('pages')
    expect(c('/werkwijze')).toBe('pages')
    expect(c('/over-ons/team')).toBe('pages')
    expect(c('/pages/x')).toBe('pages')
    expect(c('/')).toBe('pages')
  })
})

describe('contentNavItems', () => {
  it('matches the Elkedai Studio menu items', () => {
    expect(contentNavItems(layout)).toEqual([
      {
        label: 'Collecties',
        icon: 'i-lucide-files',
        children: [
          { label: 'Pagina\'s', action: { type: 'folder', name: 'collections/pages/nl' } },
          { label: 'Diensten', action: { type: 'folder', name: 'collections/diensten/nl' } },
          { label: 'Portfolio', action: { type: 'folder', name: 'collections/portfolio/nl' } },
          { label: 'Team', action: { type: 'folder', name: 'collections/team/nl' } },
        ],
      },
      {
        label: 'Navigatie',
        icon: 'i-lucide-network',
        children: [
          { label: 'Hoofdmenu', action: { type: 'menu', name: 'main' } },
          { label: 'Footerlinks', action: { type: 'menu', name: 'footer' } },
        ],
      },
    ])
  })
  it('leaves Navigatie out without menus', () => {
    expect(contentNavItems(defineSiteContent(base)).map(i => i.label)).toEqual(['Collecties'])
  })
})

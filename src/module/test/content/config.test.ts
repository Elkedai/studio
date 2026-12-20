import { describe, expect, it } from 'vitest'
import { assertContentModule, deriveContentOptions } from '../../src/elkedai-content-config'
import { layout } from './fixture'

// Elkedai's pageTree before the content layer (nuxt.config.ts, live runtime config).
const elkedaiPageTree = {
  root: 'collections/pages/nl',
  orderFile: 'trees/collections/nl/pages.yaml',
  collections: [
    { root: 'collections/diensten/nl', orderFile: 'trees/collections/nl/diensten.yaml', base: '/diensten' },
    { root: 'collections/portfolio/nl', orderFile: 'trees/collections/nl/portfolio.yaml', base: '/portfolio' },
    { root: 'collections/team/nl', orderFile: 'trees/collections/nl/team.yaml', base: '/team' },
  ],
  lockedPages: ['index', 'blog'],
  redirectsFile: 'redirects.yml',
  reservedSlugs: ['cms', '_p'],
}

const elkedaiFolderLabels = {
  'collections': 'Collecties',
  'collections/pages': 'Pagina\'s',
  'collections/pages/nl': 'Pagina\'s',
  'collections/diensten/nl': 'Diensten',
  'collections/portfolio/nl': 'Portfolio',
  'collections/team/nl': 'Team',
  'taxonomies': 'Taxonomieën',
  'taxonomies/faq/nl': 'FAQ',
  'trees': 'Volgorde',
  'navigation': 'Navigatie',
  'forms': 'Formulieren',
}

describe('deriveContentOptions', () => {
  it('derives Elkedai\'s pageTree, pageIds and folder labels from the layout', () => {
    const out = deriveContentOptions({
      content: layout,
      pageTree: { lockedPages: ['index', 'blog'], reservedSlugs: ['cms'] },
      folderLabels: { 'taxonomies': 'Taxonomieën', 'taxonomies/faq/nl': 'FAQ', 'forms': 'Formulieren' },
    }, '/cms')
    expect(out.pageTree).toEqual(elkedaiPageTree)
    expect(out.pageIds).toBe(true)
    expect(out.folderLabels).toEqual(elkedaiFolderLabels)
    expect(out.content).toEqual(layout)
    expect(Object.isFrozen(out.content)).toBe(false)
  })

  it('project keys win, per key', () => {
    const out = deriveContentOptions({ content: layout, pageIds: false, pageTree: { root: 'x', redirectsFile: 'r.yml' }, folderLabels: { trees: 'Ordening' } }, '/cms')
    expect(out.pageIds).toBe(false)
    expect(out.pageTree!.root).toBe('x')
    expect(out.pageTree!.redirectsFile).toBe('r.yml')
    expect(out.pageTree!.orderFile).toBe('trees/collections/nl/pages.yaml')
    expect(out.folderLabels!.trees).toBe('Ordening')
    expect(out.folderLabels!.navigation).toBe('Navigatie')
  })

  it('reserves _p and the first segment of the Studio route, without duplicates', () => {
    expect(deriveContentOptions({ content: layout }, '/admin/studio').pageTree!.reservedSlugs).toEqual(['_p', 'admin'])
    expect(deriveContentOptions({ content: layout, pageTree: { reservedSlugs: ['cms', '_p'] } }, '/cms').pageTree!.reservedSlugs).toEqual(['cms', '_p'])
  })

  it('leaves options without content alone and does not mutate its input', () => {
    const input = { pageTree: { root: 'pages' } }
    expect(deriveContentOptions(input, '/cms')).toBe(input)
    const withContent = { content: layout, pageTree: { lockedPages: ['index'] } }
    deriveContentOptions(withContent, '/cms')
    expect(withContent.pageTree).toEqual({ lockedPages: ['index'] })
  })
})

describe('assertContentModule', () => {
  it('throws without @nuxt/content', () => {
    expect(() => assertContentModule(false)).toThrow(/@nuxt\/content/)
    expect(() => assertContentModule(true)).not.toThrow()
  })
})

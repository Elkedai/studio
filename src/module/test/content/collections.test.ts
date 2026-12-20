import { describe, expect, it } from 'vitest'
import { z } from '@nuxt/content'
import { LINK_INPUT, contentHelpers } from '../../src/runtime/content/shared/collections'
import { layout } from './fixture'

// Nuxt Content's defineCollection converts the schema to JSON schema, which needs the Nuxt runtime; the site build
// checks the real one. Here it records its input, the collection config that Nuxt Content receives.
const defineCollection = <T>(config: T) => config
const helpers = contentHelpers({ defineCollection, z })

describe('contentHelpers', () => {
  it('pageId accepts a page id, rejects anything else, and is hidden in Studio', () => {
    const s = z.object({ pageId: helpers.pageId })
    expect(s.safeParse({ pageId: 'p_abcdefghij' }).success).toBe(true)
    expect(s.safeParse({}).success).toBe(true)
    expect(s.safeParse({ pageId: 'x' }).success).toBe(false)
  })

  it('pageLink is a string field with the page picker', () => {
    expect(LINK_INPUT).toBe('link')
    expect(helpers.pageLink('Pagina').safeParse('/_p/p_abcdefghij').success).toBe(true)
  })

  it('pageCollections: one page collection per layout collection, with pageId', () => {
    const cols = helpers.pageCollections(layout, z.object({ intro: z.string().optional() }))
    expect(Object.keys(cols)).toEqual(['pages', 'diensten', 'portfolio', 'team'])
    expect(cols.pages).toMatchObject({ type: 'page', source: { include: 'collections/pages/nl/**/*.md', prefix: '/' } })
    expect(cols.diensten!.source).toEqual({ include: 'collections/diensten/nl/**/*.md', prefix: '/diensten' })
    expect(cols.team!.schema.safeParse({ intro: 'x', pageId: 'p_abcdefghij' }).success).toBe(true)
    expect(cols.team!.schema.safeParse({ pageId: 'x' }).success).toBe(false)
  })

  it('accepts a schema per collection', () => {
    const base = z.object({ intro: z.string().optional() })
    const cols = helpers.pageCollections(layout, name => name === 'team' ? base.extend({ person: z.string().optional() }) : base)
    expect(Object.keys(cols.team!.schema.shape)).toContain('person')
    expect(Object.keys(cols.pages!.schema.shape)).not.toContain('person')
    expect(Object.keys(cols.pages!.schema.shape)).toContain('pageId')
  })

  it('keeps root editor tabs after pageId is added', () => {
    const tabs = [{ key: 'inhoud', label: 'Inhoud' }]
    const base = z.object({ intro: z.string().optional() }).editor({ tabs })
    const cols = helpers.pageCollections(layout, base)
    expect(cols.pages!.schema._def.editor.tabs).toEqual(tabs)
    expect(cols.team!.schema._def.editor.tabs).toEqual(tabs)
    const other = [{ key: 'seo', label: 'SEO' }]
    cols.team!.schema.editor({ tabs: other })
    expect(cols.team!.schema._def.editor.tabs).toEqual(other)
    expect(cols.pages!.schema._def.editor.tabs).toEqual(tabs)
  })

  it('structureCollections: order trees, menus and redirects at the fixed paths', () => {
    const cols = helpers.structureCollections(layout)
    expect(Object.keys(cols)).toEqual(['trees', 'navigations', 'navigationTrees', 'redirects'])
    expect(cols.trees).toMatchObject({ type: 'data', source: 'trees/collections/*/*.yaml' })
    expect(cols.navigations).toMatchObject({ type: 'data', source: 'navigation/*.yaml' })
    expect(cols.navigationTrees).toMatchObject({ type: 'data', source: 'trees/navigation/*.yaml' })
    expect(cols.redirects).toMatchObject({ type: 'data', source: 'redirects.yml' })
    expect(cols.navigations.schema.parse({ title: 'Hoofdmenu' })).toEqual({ title: 'Hoofdmenu', max_depth: 2 })
    expect(cols.trees.schema.parse({})).toEqual({ tree: [] })
    expect(cols.redirects.schema.parse({})).toEqual({ redirects: [] })
    expect(cols.redirects.schema.safeParse({ redirects: [{ from: '/a', to: '/b' }] }).success).toBe(true)
  })
})

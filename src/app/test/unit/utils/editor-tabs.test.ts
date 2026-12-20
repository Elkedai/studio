import type { Draft07 } from '@nuxt/content'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { resolveEditorTabs, pickTab, pickFieldsSummary } from '../../../src/utils/editor-tabs'

function schemaOf(editor: Record<string, unknown> | undefined, properties: Record<string, unknown>): Draft07 {
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    $ref: '#/definitions/pages',
    definitions: {
      pages: {
        type: 'object',
        properties,
        ...(editor ? { $content: { editor } } : {}),
      },
    },
  } as unknown as Draft07
}

const field = (tab?: string, extra: Record<string, unknown> = {}) => ({
  type: 'string',
  ...(tab || Object.keys(extra).length ? { $content: { editor: { ...(tab ? { tab } : {}), ...extra } } } : {}),
})

const tabs = [
  { key: 'inhoud', label: 'Inhoud' },
  { key: 'relaties', label: 'Relaties' },
  { key: 'persoon', label: 'Persoon' },
  { key: 'pagina', label: 'Pagina', page: true },
]

afterEach(() => vi.restoreAllMocks())

describe('resolveEditorTabs', () => {
  it('returns null without tabs', () => {
    expect(resolveEditorTabs(schemaOf(undefined, { intro: field() }), 'pages')).toBeNull()
    expect(resolveEditorTabs(schemaOf({}, { intro: field() }), 'pages')).toBeNull()
    expect(resolveEditorTabs(schemaOf({ tabs }, {}), 'missing')).toBeNull()
  })

  it('uses the config fallback when the schema root has no tabs', () => {
    const fallback = { tabs: [{ key: 'inhoud', label: 'Inhoud', body: true }, { key: 'relaties', label: 'Relaties' }], fieldTabs: { title: 'inhoud' } }
    const l = resolveEditorTabs(schemaOf(undefined, { title: field(), related: field('relaties') }), 'pages', fallback)!
    expect(l.bodyKey).toBe('inhoud')
    expect(l.tabs.find(t => t.key === 'inhoud')!.fields).toEqual(['title'])
    expect(l.tabs.find(t => t.key === 'relaties')!.fields).toEqual(['related'])
  })

  it('schema root tabs win over the fallback', () => {
    const fallback = { tabs: [{ key: 'other', label: 'Other' }] }
    const l = resolveEditorTabs(schemaOf({ tabs }, { intro: field('inhoud') }), 'pages', fallback)!
    expect(l.tabs.some(t => t.key === 'other')).toBe(false)
    expect(l.tabs.find(t => t.key === 'inhoud')!.fields).toEqual(['intro'])
  })

  it('returns null without root tabs and without fallback', () => {
    expect(resolveEditorTabs(schemaOf(undefined, { intro: field() }), 'pages', undefined)).toBeNull()
    expect(resolveEditorTabs(schemaOf(undefined, { intro: field() }), 'pages', { tabs: [] })).toBeNull()
  })

  it('puts fields in their tab, in schema order', () => {
    const l = resolveEditorTabs(schemaOf({ tabs }, { intro: field('inhoud'), related: field('relaties') }), 'pages')!
    expect(l.tabs.find(t => t.key === 'inhoud')!.fields).toEqual(['intro'])
    expect(l.tabs.find(t => t.key === 'relaties')!.fields).toEqual(['related'])
  })

  it('fieldTabs wins for fields without own tab', () => {
    const l = resolveEditorTabs(schemaOf({ tabs: [...tabs, { key: 'seo', label: 'SEO' }], fieldTabs: { title: 'inhoud', description: 'seo' } }, { title: field(), description: field() }), 'pages')!
    expect(l.tabs.find(t => t.key === 'inhoud')!.fields).toEqual(['title'])
    expect(l.tabs.find(t => t.key === 'seo')!.fields).toEqual(['description'])
  })

  it('unknown or missing tab falls back to the body tab and warns', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const l = resolveEditorTabs(schemaOf({ tabs }, { cluster: field('nope'), loose: field() }), 'pages')!
    expect(l.tabs.find(t => t.key === 'inhoud')!.fields).toEqual(['cluster', 'loose'])
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]![0]).toContain('nope')
  })

  it('body tab defaults to the first tab', () => {
    expect(resolveEditorTabs(schemaOf({ tabs }, { a: field('inhoud') }), 'pages')!.bodyKey).toBe('inhoud')
    const withBody = tabs.map(t => t.key === 'relaties' ? { ...t, body: true } : t)
    expect(resolveEditorTabs(schemaOf({ tabs: withBody }, {}), 'pages')!.bodyKey).toBe('relaties')
  })

  it('hides empty tabs unless body or page', () => {
    const l = resolveEditorTabs(schemaOf({ tabs }, { a: field('inhoud') }), 'pages')!
    const keys = l.tabs.map(t => t.key)
    expect(keys).not.toContain('persoon')
    expect(keys).not.toContain('relaties')
    expect(keys).toContain('pagina')
    expect(keys).toContain('inhoud')
  })

  it('skips hidden fields', () => {
    const l = resolveEditorTabs(schemaOf({ tabs }, { pageId: field('inhoud', { hidden: true }), stem: field('inhoud'), a: field('inhoud') }), 'pages')!
    expect(l.tabs.flatMap(t => t.fields)).toEqual(['a'])
  })
})

describe('pickTab', () => {
  const layout = () => resolveEditorTabs(schemaOf({ tabs }, { a: field('inhoud') }), 'pages')!

  it('keeps a remembered visible tab', () => {
    expect(pickTab(layout(), 'pagina')).toBe('pagina')
  })

  it('falls back to the first tab when remembered tab is not in the layout', () => {
    expect(pickTab(layout(), 'persoon')).toBe('inhoud')
  })

  it('falls back to the first tab when nothing is remembered', () => {
    expect(pickTab(layout(), undefined)).toBe('inhoud')
  })
})

describe('pickFieldsSummary', () => {
  const keys = ['heroTitle', 'title']
  it('takes the first filled key', () => {
    expect(pickFieldsSummary({ heroTitle: '', title: 'Home' }, keys)).toBe('Home')
    expect(pickFieldsSummary({ heroTitle: 'Kop', title: 'Home' }, keys)).toBe('Kop')
  })
  it('treats whitespace as empty and skips non-strings', () => {
    expect(pickFieldsSummary({ heroTitle: '   ', title: ' Home ' }, keys)).toBe('Home')
    expect(pickFieldsSummary({ heroTitle: 3, title: 'Home' }, keys)).toBe('Home')
  })
  it('returns undefined without values, keys or a filled key', () => {
    expect(pickFieldsSummary(null, keys)).toBeUndefined()
    expect(pickFieldsSummary({ title: 'Home' }, undefined)).toBeUndefined()
    expect(pickFieldsSummary({ heroTitle: '', title: '' }, keys)).toBeUndefined()
  })
})

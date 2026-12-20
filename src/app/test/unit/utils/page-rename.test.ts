import { describe, it, expect } from 'vitest'
import type { TreeItem } from '../../../src/types'
import type { PageTreeOptions, PageTreeStudio } from '../../../src/utils/page-tree-view'
import { renamePageSlug } from '../../../src/utils/page-rename'
import { pageTreeRootOf } from '../../../src/utils/page-tree-options'
import type { ElkedaiOptions } from '../../../src/types/elkedai'

/** Nested Studio tree items (folders hold their children) from a flat file list. */
function treeOf(fsPaths: string[]): TreeItem[] {
  const top: TreeItem[] = []
  for (const fsPath of fsPaths) {
    const parts = fsPath.split('/')
    let level = top
    parts.forEach((name, i) => {
      const path = parts.slice(0, i + 1).join('/')
      const isFile = i === parts.length - 1
      let item = level.find(it => it.fsPath === path)
      if (!item) {
        item = { name, fsPath: path, type: isFile ? 'file' : 'directory', prefix: null, ...(isFile ? {} : { children: [] }) }
        level.push(item)
      }
      level = item.children ?? []
    })
  }
  return top
}

/** In-memory Studio: data per fsPath, renames move the data; `failOn` makes that rename throw. */
function fakeStudio(initial: Record<string, Record<string, unknown>>, failOn?: string) {
  const data = new Map(Object.entries(initial))
  const renames: { fsPath: string, newFsPath: string }[] = []
  const studio: PageTreeStudio = {
    root: () => treeOf([...data.keys()]),
    async rename(list) {
      for (const r of list) {
        if (r.fsPath === failOn) throw new Error('kapot')
        renames.push(r)
        data.set(r.newFsPath, data.get(r.fsPath)!)
        data.delete(r.fsPath)
      }
    },
    open: async () => {},
    getData: async fsPath => data.get(fsPath),
    remove: async () => {},
    createFile: async () => {},
    async updateData(fsPath, change) {
      data.set(fsPath, change(data.get(fsPath) ?? {}))
    },
  }
  return { studio, data, renames }
}

const ROOT = 'collections/diensten/nl'
const ORDER = 'trees/collections/nl/diensten.yaml'
const DIENSTEN: PageTreeOptions = { lockedPages: [], reservedSlugs: [], redirectsFile: 'redirects.yml', root: ROOT, orderFile: ORDER, base: '/diensten', flat: true }
const dienstenFiles = () => ({
  [`${ROOT}/web.md`]: { title: 'Web' },
  [`${ROOT}/video.md`]: { title: 'Video' },
  [`${ROOT}/foto.md`]: { title: 'Foto' },
  [ORDER]: { tree: ['web', 'video', 'foto'] },
  'redirects.yml': { redirects: [] },
})

describe('renamePageSlug', () => {
  it('renames the page, writes redirect, keeps order', async () => {
    const { studio, data } = fakeStudio(dienstenFiles())
    const result = await renamePageSlug(studio, DIENSTEN, `${ROOT}/video.md`, 'film')
    expect(result).toEqual({ ok: true, newId: '/diensten/film', newFsPath: `${ROOT}/film.md`, warnings: [] })
    expect(data.has(`${ROOT}/film.md`)).toBe(true)
    expect(data.has(`${ROOT}/video.md`)).toBe(false)
    expect(data.get('redirects.yml')!.redirects).toEqual([{ from: '/diensten/video', to: '/diensten/film' }])
    expect(data.get(ORDER)!.tree).toEqual(['web', 'film', 'foto'])
  })

  it('rolls back applied renames when one fails', async () => {
    const pages: PageTreeOptions = { lockedPages: ['index'], reservedSlugs: [], redirectsFile: 'redirects.yml', root: 'pages' }
    const { studio, data, renames } = fakeStudio({
      'pages/index.md': { title: 'Home' },
      'pages/1.over-ons/index.md': { title: 'Over ons' },
      'pages/1.over-ons/1.team.md': { title: 'Ons team' },
    }, 'pages/1.over-ons/1.team.md')
    const result = await renamePageSlug(studio, pages, 'pages/1.over-ons/index.md', 'wie')
    expect(result.ok).toBe(false)
    expect(!result.ok && result.error).toMatch(/^Adres wijzigen mislukt: kapot\. Er is niets veranderd\.$/)
    expect(renames.length).toBe(2) // applied one, then reverted it
    expect(renames[1]).toEqual({ fsPath: renames[0]!.newFsPath, newFsPath: renames[0]!.fsPath })
    expect([...data.keys()].sort()).toEqual(['pages/1.over-ons/1.team.md', 'pages/1.over-ons/index.md', 'pages/index.md'])
  })

  it('refuses when the tree has problems', async () => {
    const { studio, renames } = fakeStudio({ ...dienstenFiles(), [`${ROOT}/1.web.md`]: { title: 'Web dubbel' } })
    const result = await renamePageSlug(studio, DIENSTEN, `${ROOT}/video.md`, 'film')
    expect(result).toEqual({ ok: false, error: 'Wijzigen kan pas als de meldingen in de paginaboom zijn opgelost.' })
    expect(renames).toEqual([])
  })

  it('unchanged slug or empty after slugify does nothing', async () => {
    const { studio, renames } = fakeStudio(dienstenFiles())
    expect(await renamePageSlug(studio, DIENSTEN, `${ROOT}/video.md`, 'video')).toEqual({ ok: true, unchanged: true })
    expect(await renamePageSlug(studio, DIENSTEN, `${ROOT}/video.md`, 'Video')).toEqual({ ok: true, unchanged: true })
    expect(await renamePageSlug(studio, DIENSTEN, `${ROOT}/video.md`, '  ')).toEqual({ ok: false, error: 'Gebruik letters of cijfers in het adres.' })
    expect(renames).toEqual([])
  })

  it('refuses a reserved or existing slug', async () => {
    const { studio, renames } = fakeStudio(dienstenFiles())
    expect(await renamePageSlug(studio, DIENSTEN, `${ROOT}/video.md`, 'web'))
      .toEqual({ ok: false, error: 'Daar staat al een pagina met het adres "web".' })
    const pages: PageTreeOptions = { lockedPages: ['index'], reservedSlugs: ['cms'], redirectsFile: 'redirects.yml', root: 'pages' }
    const other = fakeStudio({ 'pages/index.md': { title: 'Home' }, 'pages/1.contact.md': { title: 'Contact' } })
    expect(await renamePageSlug(other.studio, pages, 'pages/1.contact.md', 'cms'))
      .toEqual({ ok: false, error: 'Het adres "cms" is gereserveerd voor de website zelf.' })
    expect([...renames, ...other.renames]).toEqual([])
  })

  it('refuses a locked page and an unknown file', async () => {
    const pages: PageTreeOptions = { lockedPages: ['index', 'blog'], reservedSlugs: [], redirectsFile: 'redirects.yml', root: 'pages' }
    const { studio, renames } = fakeStudio({ 'pages/index.md': { title: 'Home' }, 'pages/1.blog.md': { title: 'Blog' } })
    expect(await renamePageSlug(studio, pages, 'pages/1.blog.md', 'nieuws'))
      .toEqual({ ok: false, error: 'Het adres van Blog ligt vast in de code.' })
    expect(await renamePageSlug(studio, pages, 'pages/9.weg.md', 'x'))
      .toEqual({ ok: false, error: 'Pagina niet gevonden.' })
    expect(renames).toEqual([])
  })
})

describe('pageTreeRootOf', () => {
  const meta: ElkedaiOptions = {
    pageTree: {
      root: 'collections/pages/nl',
      collections: [{ root: 'collections/diensten/nl', orderFile: 'trees/collections/nl/diensten.yaml', base: '/diensten' }],
    },
  }

  it('finds the tree root that holds the file', () => {
    expect(pageTreeRootOf(meta, 'collections/diensten/nl/video.md')).toBe('collections/diensten/nl')
    expect(pageTreeRootOf(meta, 'collections/pages/nl/contact.md')).toBe('collections/pages/nl')
  })

  it('returns null outside any tree root or without a page tree', () => {
    expect(pageTreeRootOf(meta, 'taxonomies/faq/nl/x.md')).toBeNull()
    expect(pageTreeRootOf(undefined, 'pages/contact.md')).toBeNull()
  })
})

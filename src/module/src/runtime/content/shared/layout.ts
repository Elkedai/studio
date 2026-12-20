/**
 * Elkedai fork (`studio.elkedai.content`): the content layout of a site, declared once in its `content.layout.ts`.
 * The folder structure is fixed (Statamic-style); a site only picks its collections, language, flat sections and menus:
 *
 *   collections/<name>/<locale>/            pages of a collection (`pages` from /, the others under /<name>)
 *   trees/collections/<locale>/<name>.yaml  order of a collection
 *   navigation/<handle>.yaml                menu settings; items in trees/navigation/<handle>.yaml
 *   redirects.yml                           301s of changed URLs
 *
 * Pure: no Nuxt, Vue, @nuxt/content or zod, so nuxt.config.ts, the Studio app and plain node can load it.
 */

export interface SiteCollection<N extends string = string> {
  /** Folder and URL segment, e.g. `diensten`. `pages` is required and served from the root. */
  name: N
  /** Shown in Studio (menu, breadcrumb). */
  label: string
}

export interface FlatSection {
  /** Nuxt Content collection of the section, e.g. `posts`. */
  collection: string
  /** Folder relative to content/, one file per item, e.g. `blog` or `taxonomies/faq/nl`. */
  dir: string
  /** URL prefix, e.g. `/blog`: an item is served at <url>/<file name>. */
  url: string
}

export interface SiteMenu {
  /** File name of the menu: navigation/<handle>.yaml + trees/navigation/<handle>.yaml. */
  handle: string
  label: string
}

/** `N`: the collection names, kept literal so `collectionNames` gives Nuxt Content's collection keys. */
export interface SiteContentLayout<N extends string = string> {
  readonly locale: string
  readonly collections: readonly Readonly<SiteCollection<N>>[]
  readonly flat: readonly Readonly<FlatSection>[]
  readonly menus: readonly Readonly<SiteMenu>[]
}

export interface SiteContentInput<N extends string = string> {
  locale: string
  collections: SiteCollection<N>[]
  flat?: FlatSection[]
  menus?: SiteMenu[]
}

/** Studio menu item (`studio.elkedai.nav` items). */
export interface ContentNavItem {
  label: string
  icon?: string
  action?: { type: 'folder' | 'menu', name: string }
  children?: ContentNavItem[]
}

const NAME = /^[a-z][a-z0-9-]*$/

function fail(message: string): never {
  throw new Error(`[nuxt-studio] content layout: ${message}`)
}

function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const item of Object.values(value)) freeze(item)
    Object.freeze(value)
  }
  return value
}

function unique(values: string[], what: string): void {
  const seen = new Set<string>()
  for (const value of values) {
    if (seen.has(value)) fail(`${what} "${value}" staat er twee keer in`)
    seen.add(value)
  }
}

/** Validates and freezes the layout of a site. */
export function defineSiteContent<const N extends string>(input: SiteContentInput<N>): SiteContentLayout<N> {
  if (!input?.locale || !NAME.test(input.locale)) fail(`locale "${input?.locale ?? ''}" is geen geldige taalcode`)
  const collections = (input.collections ?? []).map(c => ({ name: c.name, label: c.label }))
  const flat = (input.flat ?? []).map(f => ({ collection: f.collection, dir: f.dir, url: f.url }))
  const menus = (input.menus ?? []).map(m => ({ handle: m.handle, label: m.label }))

  if (!collections.some(c => c.name === 'pages')) fail('de collectie "pages" ontbreekt')
  for (const c of collections) {
    if (!NAME.test(c.name)) fail(`collectienaam "${c.name}" mag alleen kleine letters, cijfers en - bevatten`)
    if (!c.label) fail(`collectie "${c.name}" heeft geen label`)
  }
  unique(collections.map(c => c.name), 'collectie')
  for (const f of flat) {
    if (!f.collection) fail('een platte sectie heeft geen collectie')
    if (!f.dir || f.dir.startsWith('/') || f.dir.split('/').includes('..')) fail(`map "${f.dir}" moet relatief zijn, zonder ..`)
    if (!f.url?.startsWith('/')) fail(`url "${f.url}" moet met / beginnen`)
  }
  unique(flat.map(f => f.collection), 'platte sectie')
  for (const m of menus) {
    if (!NAME.test(m.handle)) fail(`menunaam "${m.handle}" mag alleen kleine letters, cijfers en - bevatten`)
    if (!m.label) fail(`menu "${m.handle}" heeft geen label`)
  }
  unique(menus.map(m => m.handle), 'menu')

  return freeze({ locale: input.locale, collections, flat, menus })
}

/** Names of the page collections, `pages` included, in layout order. */
export const collectionNames = <N extends string>(layout: SiteContentLayout<N>): N[] => layout.collections.map(c => c.name)

/** Folder of one collection and language, relative to content/ (trailing slash). */
export const pagesRoot = (layout: SiteContentLayout, name = 'pages', locale = layout.locale): string => `collections/${name}/${locale}/`

/** Order file of one collection and language, relative to content/. */
export const treeFile = (layout: SiteContentLayout, name = 'pages', locale = layout.locale): string => `trees/collections/${locale}/${name}.yaml`

/** URL prefix of a collection's entries ('/' for pages). */
export const collectionBase = (name: string): string => name === 'pages' ? '/' : `/${name}`

/** Collection that serves a URL of the default language: `/diensten/video` → diensten, `/diensten` → pages. */
export function collectionForPath(layout: SiteContentLayout, path: string): string {
  const [first, ...rest] = path.split('/').filter(Boolean)
  return rest.length === 1 && first !== 'pages' && collectionNames(layout).includes(first!) ? first! : 'pages'
}

const withSlash = (dir: string) => dir.endsWith('/') ? dir : `${dir}/`

/** URL of a content file (path relative to content/), or null when it is no page. */
export function routeFromContentPath(layout: SiteContentLayout, fsPath: string): string | null {
  if (!fsPath.endsWith('.md')) return null
  const flat = layout.flat.find(f => fsPath.startsWith(withSlash(f.dir)) && !fsPath.slice(withSlash(f.dir).length).includes('/'))
  if (flat) return `${flat.url}/${fsPath.slice(withSlash(flat.dir).length, -3)}`
  const m = fsPath.match(/^collections\/([^/]+)\/([^/]+)\/(.+)\.md$/)
  if (!m || !collectionNames(layout).includes(m[1]!)) return null
  const base = [m[2] === layout.locale ? '' : `/${m[2]}`, m[1] === 'pages' ? '' : `/${m[1]}`].join('')
  const segments = m[3]!.split('/').map(s => s.replace(/^\d+\./, ''))
  if (segments[segments.length - 1] === 'index') segments.pop()
  return segments.length ? `${base}/${segments.join('/')}` : base || '/'
}

/** Studio menu items for the collections and menus of the layout, to spread into `studio.elkedai.nav`. */
export function contentNavItems(layout: SiteContentLayout): ContentNavItem[] {
  const items: ContentNavItem[] = [{
    label: 'Collecties',
    icon: 'i-lucide-files',
    children: layout.collections.map(c => ({ label: c.label, action: { type: 'folder' as const, name: pagesRoot(layout, c.name).slice(0, -1) } })),
  }]
  if (layout.menus.length) {
    items.push({
      label: 'Navigatie',
      icon: 'i-lucide-network',
      children: layout.menus.map(m => ({ label: m.label, action: { type: 'menu' as const, name: m.handle } })),
    })
  }
  return items
}

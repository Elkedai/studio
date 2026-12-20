// Elkedai fork (`studio.elkedai.content`): order of a collection per language
// (content/trees/collections/<locale>/<name>.yaml): the same tree as content/collections/<name>/<locale>/, by slug. File names carry no
// numeric prefix; the Studio page tree keeps this file up to date (move, rename, new page, delete).
//
//   pages:
//     - contact
//     - diensten:        # a page with children: diensten/index.md + diensten/<child>.md
//         - video
//     - werkwijze
//
// Home (index.md) is always first and not listed. A page missing from the list comes last on its level (in
// the order given to syncPageOrder, else by name); an entry without a page is ignored. checkPageOrder reports both.

export type PageOrderEntry = string | { [slug: string]: PageOrder }
export type PageOrder = PageOrderEntry[]

const PREFIX = /^\d+\./
const slugOf = (segment: string) => segment.replace(PREFIX, '')

/** Slug and children of one entry (`'contact'` or `{ diensten: [...] }`). */
export function entryOf(entry: PageOrderEntry): { slug: string, children: PageOrder } {
  if (typeof entry === 'string') return { slug: entry, children: [] }
  const [slug, children] = Object.entries(entry)[0] ?? ['', []]
  return { slug, children: Array.isArray(children) ? children : [] }
}

interface Node { slug: string, children: Node[] }

/** Page tree (by slug, prefixes stripped) of the `.md` paths under `root`, in the order given; Home left out. */
function treeOf(fsPaths: readonly string[], root: string): Node[] {
  const top: Node[] = []
  const nodeAt = (segments: string[]): Node => {
    let level = top
    let node: Node | undefined
    for (const segment of segments) {
      const slug = slugOf(segment)
      node = level.find(n => n.slug === slug)
      if (!node) level.push(node = { slug, children: [] })
      level = node.children
    }
    return node!
  }
  for (const fsPath of fsPaths) {
    if (!fsPath.startsWith(root) || !fsPath.endsWith('.md')) continue
    const segments = fsPath.slice(root.length, -'.md'.length).split('/')
    if (segments.length === 1 && segments[0] === 'index') continue
    nodeAt(segments.at(-1) === 'index' ? segments.slice(0, -1) : segments)
  }
  return top
}

function sync(order: PageOrder, nodes: Node[]): PageOrder {
  const result: PageOrder = []
  const used = new Set<string>()
  const emit = (node: Node, children: PageOrder) => {
    used.add(node.slug)
    result.push(node.children.length ? { [node.slug]: sync(children, node.children) } : node.slug)
  }
  for (const entry of order) {
    const { slug, children } = entryOf(entry)
    const node = nodes.find(n => n.slug === slug)
    if (node && !used.has(slug)) emit(node, children)
  }
  for (const node of nodes) if (!used.has(node.slug)) emit(node, [])
  return result
}

/**
 * The order with every page of `fsPaths` in it: listed pages keep their place, missing ones are appended in the
 *  order of `fsPaths`, entries without a page are dropped.
 */
export function syncPageOrder(order: PageOrder, fsPaths: readonly string[], root: string): PageOrder {
  return sync(order, treeOf(fsPaths, root))
}

/** Problems for the content check (Dutch, shown to editors): pages missing from the order, entries without a page. */
export function checkPageOrder(order: PageOrder, fsPaths: readonly string[], root: string): string[] {
  const problems: string[] = []
  const walk = (entries: PageOrder, nodes: Node[], at: string) => {
    const seen = new Set<string>()
    for (const entry of entries) {
      const { slug, children } = entryOf(entry)
      const node = nodes.find(n => n.slug === slug)
      if (!slug) problems.push(`lege regel onder ${at || '/'}`)
      else if (seen.has(slug)) problems.push(`${at}/${slug} staat er twee keer in`)
      else if (!node) problems.push(`${at}/${slug} heeft geen pagina`)
      else walk(children, node.children, `${at}/${slug}`)
      seen.add(slug)
    }
    for (const node of nodes) if (!seen.has(node.slug)) problems.push(`${at}/${node.slug} ontbreekt`)
  }
  walk(order, treeOf(fsPaths, root), '')
  return problems
}

/** Sort key of one stem segment on its level: `index` first, then the place in the order, then legacy prefix, name. */
function rank(segment: string, level: PageOrder): [number, number, number, string] {
  if (segment === 'index') return [-1, 0, 0, '']
  const slug = slugOf(segment)
  const at = level.findIndex(e => entryOf(e).slug === slug)
  const prefix = segment.match(PREFIX) ? Number.parseInt(segment, 10) : Number.MAX_SAFE_INTEGER
  return [at < 0 ? Number.MAX_SAFE_INTEGER : at, prefix, 0, slug]
}

/** Page stem without its language folder: `collections/pages/nl/diensten/video` → `diensten/video`. */
const relStem = (stem: string) => stem.replace(/^collections\/[^/]+\/[^/]+\//, '')

/** Compares two page stems (`collections/pages/nl/diensten/video` or `diensten/video`) in page-tree order. */
export function compareStems(order: PageOrder, a: string, b: string): number {
  const sa = relStem(a).split('/')
  const sb = relStem(b).split('/')
  let level = order
  for (let i = 0; i < Math.min(sa.length, sb.length); i++) {
    const [ka, kb] = [rank(sa[i]!, level), rank(sb[i]!, level)]
    for (const k of [0, 1, 2] as const) if (ka[k] !== kb[k]) return ka[k] - kb[k]
    if (ka[3] !== kb[3]) return ka[3] < kb[3] ? -1 : 1
    const entry = level.find(e => entryOf(e).slug === slugOf(sa[i]!))
    level = entry ? entryOf(entry).children : []
  }
  return sa.length - sb.length
}

/**
 * Pages of one collection in tree order: by URL below the collection's `base` (`/` for pages, `/diensten` for
 *  services), a page before its subpages, unlisted ones last by name.
 */
export function sortByOrder<P extends { path: string }>(pages: readonly P[], order: PageOrder = [], base = '/'): P[] {
  const rel = (path: string) => path.slice(base.length).replace(/^\/+/, '') || 'index'
  return [...pages].sort((a, b) => compareStems(order, rel(a.path), rel(b.path)))
}

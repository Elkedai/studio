/**
 * Page tree planner: turns "move page X to parent P at position i" into file renames + redirects (+ a new order).
 *
 * Structure lives in a pages folder (`root`, default `pages`; e.g. `collections/pages/nl` per language):
 * - Home:                 <root>/index.md
 * - page without children: <root>/<slug>.md
 * - page with children:   <root>/<slug>/index.md + its children
 *
 * Two ways to keep the order (TreeLayout.order):
 * - order file (Statamic-style tree, `pageTree.orderFile`): file names carry no number, the order is a nested list
 *   of slugs (`['contact', { diensten: ['video'] }]`). A move only changes the order; a rename moves one page.
 * - numeric prefixes (no order file, Nuxt Content strips them from URLs): `<n>.<slug>`, renumbered on a move.
 *
 * Pure functions, no imports: used by the page tree view (utils/page-tree-view.ts) and its unit tests.
 */

export interface PageFile { fsPath: string, title?: string }

export interface PageNode {
  /** Route before any move, used as stable id. */
  id: string
  slug: string
  title: string
  route: string
  fsPath: string
  locked: boolean
  children: PageNode[]
}

export interface Rename { fsPath: string, newFsPath: string }
export interface Redirect { from: string, to: string }
/** parentId null = top level; index counts the target siblings, excluding Home and the moved page. */
export interface MoveTarget { parentId: string | null, index: number }
/** `order`: the new page order when the layout uses an order file (write it to that file). */
export type MovePlan = { ok: true, renames: Rename[], redirects: Redirect[], order?: PageOrder } | { ok: false, reason: string }

/** Order file content: a nested list of slugs, `'contact'` or `{ diensten: [...] }` for a page with children. */
export type PageOrderEntry = string | { [slug: string]: PageOrder }
export type PageOrder = PageOrderEntry[]

/**
 * Where the pages live and how their order is kept: `order` null = numeric prefixes in the file names.
 * `base`: URL prefix of the entries (`/diensten` for a collection; '' for pages, which also have Home).
 * `flat`: a list without nesting (a collection such as diensten).
 */
export interface TreeLayout { root: string, order: PageOrder | null, base?: string, flat?: boolean }
const PREFIXED: TreeLayout = { root: 'pages', order: null }

const HOME_ID = '/'
const PREFIX_RE = /^(\d+)\.(.+)$/

export function titleFromSlug(slug: string): string {
  const words = slug.replace(/-+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

function splitPrefix(segment: string): { prefix: number | null, slug: string } {
  const match = segment.match(PREFIX_RE)
  return match ? { prefix: Number(match[1]), slug: match[2]! } : { prefix: null, slug: segment }
}

/** Slug and children of one order entry. */
export function orderEntry(entry: PageOrderEntry): { slug: string, children: PageOrder } {
  if (typeof entry === 'string') return { slug: entry, children: [] }
  const [slug, children] = Object.entries(entry ?? {})[0] ?? ['', []]
  return { slug, children: Array.isArray(children) ? children : [] }
}

/** The order of a tree (Home left out), for the order file. */
export function orderOf(tree: PageNode[]): PageOrder {
  return tree.filter(n => n.id !== HOME_ID).map(n => n.children.length ? { [n.slug]: orderOf(n.children) } : n.slug)
}

interface DraftNode extends PageNode { prefix: number | null }

export function buildPageTree(files: PageFile[], lockedSlugs: string[], { root: ROOT, order, base = '' }: TreeLayout = PREFIXED): PageNode[] {
  const byFolder = new Map<string, DraftNode>() // folder path → page node of that folder
  const topLevel: DraftNode[] = []
  let home: DraftNode | undefined

  // Parents first: shorter paths before longer ones, and a folder's index.md before its siblings.
  const depth = (fsPath: string) => fsPath.split('/').length - (fsPath.endsWith('/index.md') ? 0.5 : 0)
  const sorted = files
    .filter(f => f.fsPath.startsWith(`${ROOT}/`) && f.fsPath.endsWith('.md'))
    .sort((a, b) => depth(a.fsPath) - depth(b.fsPath))

  for (const file of sorted) {
    const parts = file.fsPath.slice(ROOT.length + 1, -'.md'.length).split('/')
    const isFolderIndex = parts.length > 1 && parts[parts.length - 1] === 'index'
    if (parts.length === 1 && parts[0] === 'index' && !base) {
      home = { id: HOME_ID, slug: 'index', title: file.title || 'Home', route: HOME_ID, fsPath: file.fsPath, locked: true, children: [], prefix: null }
      continue
    }
    const own = isFolderIndex ? parts[parts.length - 2]! : parts[parts.length - 1]!
    const parentSegments = isFolderIndex ? parts.slice(0, -2) : parts.slice(0, -1)
    const { prefix, slug } = splitPrefix(own)
    const parentRoute = parentSegments.map(s => splitPrefix(s).slug).join('/')
    const route = `${base}/${parentRoute ? `${parentRoute}/` : ''}${slug}`
    const node: DraftNode = {
      id: route,
      slug,
      title: file.title || titleFromSlug(slug),
      route,
      fsPath: file.fsPath,
      locked: lockedSlugs.includes(slug),
      children: [],
      prefix,
    }
    if (isFolderIndex) byFolder.set([ROOT, ...parts.slice(0, -1)].join('/'), node)
    const parentFolder = [ROOT, ...parentSegments].join('/')
    const parent = parentSegments.length ? byFolder.get(parentFolder) : undefined
    if (parent) parent.children.push(node)
    else topLevel.push(node)
  }

  // Order file: listed pages in list order, the rest after them (by prefix, then name). Prefixes otherwise.
  const sortLevel = (nodes: DraftNode[], level: PageOrder): PageNode[] => {
    const at = (n: DraftNode) => {
      const i = level.findIndex(e => orderEntry(e).slug === n.slug)
      return i < 0 ? Infinity : i
    }
    return nodes
      .sort((a, b) => (at(a) - at(b)) || (a.prefix ?? Infinity) - (b.prefix ?? Infinity) || a.slug.localeCompare(b.slug))
      .map(({ prefix: _prefix, ...node }) => {
        const entry = level.find(e => orderEntry(e).slug === node.slug)
        return { ...node, children: sortLevel(node.children as DraftNode[], entry ? orderEntry(entry).children : []) }
      })
  }
  const sortTree = (nodes: DraftNode[]) => sortLevel(nodes, order ?? [])

  return home ? [sortTree([home])[0]!, ...sortTree(topLevel)] : sortTree(topLevel)
}

/**
 * Layouts the planner cannot move safely; the tree blocks moves while any exist (messages in Dutch, shown to editors).
 * - a page in a folder without index.md: it has no parent node, so a move elsewhere would relocate it;
 * - two files with the same URL (`contact.md` next to `3.contact.md`, `x.md` next to `x/index.md`).
 */
export function findProblems(files: PageFile[], { root: ROOT }: TreeLayout = PREFIXED): string[] {
  const pages = files.filter(f => f.fsPath.startsWith(`${ROOT}/`) && f.fsPath.endsWith('.md'))
  const paths = new Set(pages.map(f => f.fsPath))
  const problems: string[] = []
  const byRoute = new Map<string, string[]>()
  for (const { fsPath } of pages) {
    const parts = fsPath.slice(ROOT.length + 1, -'.md'.length).split('/')
    const isFolderIndex = parts.length > 1 && parts[parts.length - 1] === 'index'
    const folders = isFolderIndex ? parts.slice(0, -2) : parts.slice(0, -1)
    const missing = folders.findIndex((_, i) => !paths.has([ROOT, ...folders.slice(0, i + 1), 'index.md'].join('/')))
    if (missing >= 0) {
      const folder = [ROOT, ...folders.slice(0, missing + 1)].join('/')
      problems.push(`${fsPath} staat in map ${folder} zonder index.md. Voeg ${folder}/index.md toe of verplaats het bestand.`)
    }
    const own = isFolderIndex ? parts.slice(0, -1) : parts
    const route = parts.length === 1 && parts[0] === 'index' ? HOME_ID : `/${own.map(p => splitPrefix(p).slug).join('/')}`
    byRoute.set(route, [...(byRoute.get(route) ?? []), fsPath])
  }
  for (const [route, fsPaths] of byRoute) {
    if (fsPaths.length > 1) problems.push(`Meerdere bestanden hebben adres ${route}: ${fsPaths.join(', ')}. Hernoem of verwijder er een.`)
  }
  return problems
}

function findNode(nodes: PageNode[], id: string): PageNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node
    const found = findNode(node.children, id)
    if (found) return found
  }
}

function findParentList(tree: PageNode[], id: string): PageNode[] | undefined {
  const search = (nodes: PageNode[]): PageNode[] | undefined => {
    if (nodes.some(n => n.id === id)) return nodes
    for (const node of nodes) {
      const found = search(node.children)
      if (found) return found
    }
  }
  return search(tree)
}

/** Message for a top-level slug the site uses itself (`pageTree.reservedSlugs`, e.g. `cms` for the login). */
const reservedMessage = (slug: string) => `Het adres "${slug}" is gereserveerd voor de website zelf.`

export function canMove(tree: PageNode[], id: string, target: MoveTarget, reserved: readonly string[] = [], tl: TreeLayout = PREFIXED): string | null {
  const node = findNode(tree, id)
  if (!node) return 'Pagina niet gevonden.'
  if (tl.flat && target.parentId !== null) return 'In deze collectie staan geen pagina\'s onder elkaar.'
  if (node.id === HOME_ID) return 'Home staat altijd bovenaan.'
  if (target.parentId === HOME_ID) return 'Onder Home kunnen geen pagina\'s staan.'
  if (node.locked && target.parentId !== null) return `${node.title} is vergrendeld en kan niet onder een andere pagina.`
  let siblings: PageNode[]
  if (target.parentId === null) {
    siblings = tree.filter(n => n.id !== HOME_ID)
  }
  else {
    const parent = findNode(tree, target.parentId)
    if (!parent) return 'Doelpagina niet gevonden.'
    if (parent.locked) return `Onder ${parent.title} kunnen geen pagina's staan.`
    if (parent.id === node.id || findNode(node.children, parent.id)) return 'Een pagina kan niet onder zichzelf staan.'
    siblings = parent.children
  }
  const others = siblings.filter(n => n.id !== node.id)
  if (target.parentId === null && reserved.includes(node.slug)) return reservedMessage(node.slug)
  if (others.some(n => n.slug === node.slug)) return `Daar staat al een pagina met het adres "${node.slug}".`
  if (!Number.isInteger(target.index) || target.index < 0 || target.index > others.length) return 'Ongeldige positie.'
  return null
}

function clone(nodes: PageNode[]): PageNode[] {
  return nodes.map(n => ({ ...n, children: clone(n.children) }))
}

/** Desired fsPath and route of every node, by id (no number in the name when the order lives in a file). */
function layout(tree: PageNode[], { root: ROOT, order, base = '' }: TreeLayout): Map<string, { fsPath: string, route: string }> {
  const result = new Map<string, { fsPath: string, route: string }>()
  const walk = (nodes: PageNode[], dir: string, parentRoute: string) => {
    nodes.forEach((node, i) => {
      const name = order ? node.slug : `${i + 1}.${node.slug}`
      const route = `${parentRoute}/${node.slug}`
      if (node.children.length) {
        result.set(node.id, { fsPath: `${dir}/${name}/index.md`, route })
        walk(node.children, `${dir}/${name}`, route)
      }
      else {
        result.set(node.id, { fsPath: `${dir}/${name}.md`, route })
      }
    })
  }
  const home = tree.find(n => n.id === HOME_ID)
  if (home) result.set(home.id, { fsPath: home.fsPath, route: HOME_ID })
  walk(tree.filter(n => n.id !== HOME_ID), ROOT, base)
  return result
}

/**
 * Orders renames so that no step overwrites a file that still exists. With unique slugs per level a target
 * path can only be taken by a file that moves away itself, so an order always exists; fail loudly if not.
 */
function orderRenames(renames: Rename[], existing: string[]): Rename[] {
  const present = new Set(existing)
  const pending = [...renames]
  const ordered: Rename[] = []
  while (pending.length) {
    const index = pending.findIndex(r => !present.has(r.newFsPath))
    if (index < 0) throw new Error(`Page tree: no safe rename order for ${pending.map(r => r.newFsPath).join(', ')}`)
    const [rename] = pending.splice(index, 1)
    present.delete(rename!.fsPath)
    present.add(rename!.newFsPath)
    ordered.push(rename!)
  }
  return ordered
}

/** Renames + redirects (+ order) that turn `tree` into `next` (same node ids, new order/nesting/slugs). */
function diffPlan(tree: PageNode[], next: PageNode[], tl: TreeLayout): MovePlan {
  const desired = layout(next, tl)
  const renames: Rename[] = []
  const redirects: Redirect[] = []
  const visit = (nodes: PageNode[]) => {
    for (const n of nodes) {
      const want = desired.get(n.id)!
      if (want.fsPath !== n.fsPath) renames.push({ fsPath: n.fsPath, newFsPath: want.fsPath })
      if (want.route !== n.route) redirects.push({ from: n.route, to: want.route })
      visit(n.children)
    }
  }
  visit(tree)

  const existing: string[] = []
  const collect = (nodes: PageNode[]) => nodes.forEach((n) => {
    existing.push(n.fsPath)
    collect(n.children)
  })
  collect(tree)

  const plan: MovePlan = { ok: true, renames: orderRenames(renames, existing), redirects }
  return tl.order ? { ...plan, order: orderOf(next) } : plan
}

export function planMove(tree: PageNode[], id: string, target: MoveTarget, reserved: readonly string[] = [], tl: TreeLayout = PREFIXED): MovePlan {
  const reason = canMove(tree, id, target, reserved, tl)
  if (reason) return { ok: false, reason }

  const next = clone(tree)
  const fromList = findParentList(next, id)!
  const [node] = fromList.splice(fromList.findIndex(n => n.id === id), 1)
  if (target.parentId === null) {
    const homeOffset = next[0]?.id === HOME_ID ? 1 : 0
    next.splice(target.index + homeOffset, 0, node!)
  }
  else {
    findNode(next, target.parentId)!.children.splice(target.index, 0, node!)
  }

  return diffPlan(tree, next, tl)
}

export function mergeRedirects(existing: Redirect[], added: Redirect[], liveRoutes: string[]): Redirect[] {
  const map = new Map<string, string>()
  for (const { from, to } of [...existing, ...added]) {
    map.delete(from) // re-insert so the newest entry keeps its order
    map.set(from, to)
  }
  // A live page always wins over a redirect from its URL.
  for (const route of liveRoutes) map.delete(route)
  const resolve = (from: string) => {
    const seen = new Set([from])
    let to = map.get(from)!
    while (map.has(to) && !seen.has(to)) {
      seen.add(to)
      to = map.get(to)!
    }
    return to
  }
  const result: Redirect[] = []
  for (const from of map.keys()) {
    const to = resolve(from)
    if (to !== from) result.push({ from, to })
  }
  return result
}

/** Siblings list a page lives in, the parent's id (null = top level) and its index, Home excluded. */
function locate(tree: PageNode[], id: string): { parentId: string | null, siblings: PageNode[], index: number } | null {
  const search = (nodes: PageNode[], parentId: string | null): ReturnType<typeof locate> => {
    const siblings = parentId === null ? nodes.filter(n => n.id !== HOME_ID) : nodes
    const index = siblings.findIndex(n => n.id === id)
    if (index >= 0) return { parentId, siblings, index }
    for (const node of nodes) {
      const found = search(node.children, node.id)
      if (found) return found
    }
    return null
  }
  return search(tree, null)
}

/** Target for dropping page `movingId` before, after or inside row `overId`; null when there is none. */
export function dropTarget(tree: PageNode[], movingId: string, overId: string, position: 'before' | 'after' | 'inside'): MoveTarget | null {
  if (overId === HOME_ID) {
    if (position === 'after') return { parentId: null, index: 0 }
    if (position === 'inside') return { parentId: HOME_ID, index: 0 } // rejected by canMove
    return null
  }
  if (position === 'inside') {
    const over = findNode(tree, overId)
    if (!over) return null
    return { parentId: over.id, index: over.children.filter(n => n.id !== movingId).length }
  }
  const spot = locate(tree, overId)
  if (!spot) return null
  const without = spot.siblings.filter(n => n.id !== movingId)
  const overIndex = without.findIndex(n => n.id === overId)
  if (overIndex < 0) return null
  return { parentId: spot.parentId, index: position === 'before' ? overIndex : overIndex + 1 }
}

/** Target for a keyboard move of page `id`; null when the move is not possible from here. */
export function keyboardTarget(tree: PageNode[], id: string, direction: 'up' | 'down' | 'left' | 'right'): MoveTarget | null {
  const spot = locate(tree, id)
  if (!spot) return null
  const { parentId, siblings, index } = spot
  switch (direction) {
    case 'up':
      return index > 0 ? { parentId, index: index - 1 } : null
    case 'down':
      return index < siblings.length - 1 ? { parentId, index: index + 1 } : null
    case 'right': {
      const previous = siblings[index - 1]
      return previous ? { parentId: previous.id, index: previous.children.length } : null
    }
    case 'left': {
      if (parentId === null) return null
      const parentSpot = locate(tree, parentId)
      return parentSpot ? { parentId: parentSpot.parentId, index: parentSpot.index + 1 } : null
    }
  }
}

/** URL slug from a title: lowercase, accents stripped, words joined with dashes. Empty when nothing usable is left. */
export function slugify(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** File for a new page: last on the top level, unique URL (`-2`, `-3`, …). Returns a Dutch reason when impossible.
 *  With an order file, `order` is the new order (the page appended). */
export function newPage(tree: PageNode[], title: string, reserved: readonly string[] = [], { root: ROOT, order, base: routeBase = '' }: TreeLayout = PREFIXED): { fsPath: string, route: string, order?: PageOrder } | string {
  const base = slugify(title)
  if (!base) return 'Geef de pagina een titel met letters of cijfers.'
  const topLevel = tree.filter(n => n.id !== HOME_ID)
  const taken = new Set(['index', ...reserved, ...topLevel.map(n => n.slug)])
  let slug = base
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`
  if (order) return { fsPath: `${ROOT}/${slug}.md`, route: `${routeBase}/${slug}`, order: [...orderOf(tree), slug] }
  const prefixes = topLevel.map(n => splitPrefix(n.fsPath.slice(ROOT.length + 1).split('/')[0]!.replace(/\.md$/, '')).prefix ?? 0)
  const prefix = Math.max(0, ...prefixes) + 1
  return { fsPath: `${ROOT}/${prefix}.${slug}.md`, route: `/${slug}` }
}

/** Change a page's URL slug (title stays): the page and its children move, old URLs get redirects. */
export function planRenameSlug(tree: PageNode[], id: string, input: string, reserved: readonly string[] = [], tl: TreeLayout = PREFIXED): MovePlan {
  const node = findNode(tree, id)
  if (!node) return { ok: false, reason: 'Pagina niet gevonden.' }
  if (node.id === HOME_ID) return { ok: false, reason: 'Het adres van Home ligt vast.' }
  if (node.locked) return { ok: false, reason: `Het adres van ${node.title} ligt vast in de code.` }
  const slug = slugify(input)
  if (!slug) return { ok: false, reason: 'Gebruik letters of cijfers in het adres.' }
  if (slug === node.slug) return { ok: true, renames: [], redirects: [] }
  const parentList = findParentList(tree, id) ?? []
  if (parentList === tree && reserved.includes(slug)) return { ok: false, reason: reservedMessage(slug) }
  const siblings = parentList.filter(n => n.id !== id && n.id !== HOME_ID)
  if (slug === 'index' || siblings.some(n => n.slug === slug)) return { ok: false, reason: `Daar staat al een pagina met het adres "${slug}".` }
  const next = clone(tree)
  findNode(next, id)!.slug = slug
  return diffPlan(tree, next, tl)
}

/** Files to remove when deleting a page: the page and all its children; `order` is the order without them. */
export function planDelete(tree: PageNode[], id: string): { ok: true, fsPaths: string[], routes: string[], order: PageOrder } | { ok: false, reason: string } {
  const node = findNode(tree, id)
  if (!node) return { ok: false, reason: 'Pagina niet gevonden.' }
  if (node.id === HOME_ID) return { ok: false, reason: 'Home kan niet worden verwijderd.' }
  if (node.locked) return { ok: false, reason: `${node.title} is vergrendeld en kan niet worden verwijderd.` }
  const all: PageNode[] = []
  const walk = (n: PageNode) => {
    all.push(n)
    n.children.forEach(walk)
  }
  walk(node)
  const without = (nodes: PageNode[]): PageNode[] => nodes.filter(n => n.id !== id).map(n => ({ ...n, children: without(n.children) }))
  return { ok: true, fsPaths: all.map(n => n.fsPath), routes: all.map(n => n.route), order: orderOf(without(tree)) }
}

/** Ids to show for a search (matches on title or URL, plus their ancestors); null = show everything. */
export function filterTree(tree: PageNode[], query: string): Set<string> | null {
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036F]/g, '').toLowerCase()
  const q = normalize(query.trim())
  if (!q) return null
  const visible = new Set<string>()
  const walk = (nodes: PageNode[], ancestors: string[]) => {
    for (const n of nodes) {
      if (normalize(n.title).includes(q) || n.route.includes(q)) [...ancestors, n.id].forEach(a => visible.add(a))
      walk(n.children, [...ancestors, n.id])
    }
  }
  walk(tree, [])
  return visible
}

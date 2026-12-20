/**
 * Elkedai fork: site menus as Statamic navigation trees (pages/menu.vue). A menu lives in
 * `content/trees/navigation/<handle>.yaml` as `tree: [...]`; its settings (`title`, `max_depth`) in
 * `content/navigation/<handle>.yaml`. An item points at a page (`entry`: its pageId, the label follows the page title
 * unless `title` is set) or at a URL (`url`, with `title`). Pure functions: every change returns a new tree.
 */
export interface MenuItem {
  id: string
  /** pageId of the page this item links to. */
  entry?: string
  /** Link target when the item is no page: a full URL or a site path. */
  url?: string
  /** Own text; for a page item it overrides the page title. */
  title?: string
  /** Open in a new tab (external links). */
  new_tab?: boolean
  children?: MenuItem[]
}

/** Where an item goes: parent (null = top level) and index among its siblings without the moving item. */
export interface MenuTarget {
  parentId: string | null
  index: number
}

export type MenuDirection = 'up' | 'down' | 'left' | 'right'

export function newMenuId(): string {
  return Math.random().toString(36).slice(2, 10).padEnd(8, '0')
}

const text = (value: unknown): string => typeof value === 'string' ? value.trim() : ''

/** A menu read from YAML: broken entries dropped, missing or duplicate ids replaced, empty children removed. */
export function normalizeMenu(input: unknown, makeId: () => string = newMenuId): MenuItem[] {
  const seen = new Set<string>()
  const walk = (list: unknown): MenuItem[] => {
    if (!Array.isArray(list)) return []
    const items: MenuItem[] = []
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') continue
      const entry = raw as Record<string, unknown>
      const page = text(entry.entry)
      const url = text(entry.url)
      if (!page && !url) continue
      let id = text(entry.id)
      if (!id || seen.has(id)) id = makeId()
      seen.add(id)
      const item: MenuItem = { id }
      if (page) item.entry = page
      else item.url = url
      if (text(entry.title)) item.title = text(entry.title)
      if (entry.new_tab === true) item.new_tab = true
      const children = walk(entry.children)
      if (children.length) item.children = children
      items.push(item)
    }
    return items
  }
  return walk(input)
}

interface Found { item: MenuItem, parentId: string | null, index: number, depth: number, siblings: MenuItem[] }

function find(tree: MenuItem[], id: string): Found | null {
  const walk = (items: MenuItem[], parentId: string | null, depth: number): Found | null => {
    for (const [index, item] of items.entries()) {
      if (item.id === id) return { item, parentId, index, depth, siblings: items }
      const inner = walk(item.children ?? [], item.id, depth + 1)
      if (inner) return inner
    }
    return null
  }
  return walk(tree, null, 1)
}

// JSON, not structuredClone: callers pass Vue reactive proxies, which structuredClone refuses.
const clone = (tree: MenuItem[]): MenuItem[] => JSON.parse(JSON.stringify(tree)) as MenuItem[]

/** Levels an item takes up: 1, plus its deepest child chain. */
function height(item: MenuItem): number {
  return 1 + Math.max(0, ...(item.children ?? []).map(height))
}

function contains(item: MenuItem, id: string): boolean {
  return (item.children ?? []).some(child => child.id === id || contains(child, id))
}

function setChildren(item: MenuItem, children: MenuItem[]) {
  if (children.length) item.children = children
  else delete item.children
}

/** The tree with the item moved, or the Dutch reason it cannot go there. */
export function moveItem(tree: MenuItem[], id: string, target: MenuTarget, maxDepth: number): MenuItem[] | string {
  const copy = clone(tree)
  const moving = find(copy, id)
  if (!moving) return 'Dit item bestaat niet meer.'
  if (target.parentId === id || (target.parentId && contains(moving.item, target.parentId))) {
    return 'Een item kan niet in zichzelf.'
  }
  const parent = target.parentId ? find(copy, target.parentId) : null
  if (target.parentId && !parent) return 'Dit item bestaat niet meer.'
  const level = parent ? parent.depth + 1 : 1
  if (level + height(moving.item) - 1 > maxDepth) {
    return maxDepth <= 1 ? 'Dit menu heeft geen submenu\'s.' : `Dit menu heeft maximaal ${maxDepth} niveaus.`
  }

  moving.siblings.splice(moving.index, 1)
  if (moving.parentId) setChildren(find(copy, moving.parentId)!.item, moving.siblings)
  const list = parent ? [...(parent.item.children ?? [])] : copy
  list.splice(Math.max(0, Math.min(target.index, list.length)), 0, moving.item)
  if (parent) setChildren(parent.item, list)
  return copy
}

/** Target for dropping `movingId` before, after or inside `overId` (null when it makes no sense). */
export function dropTarget(tree: MenuItem[], movingId: string, overId: string, position: 'before' | 'after' | 'inside'): MenuTarget | null {
  if (movingId === overId) return null
  const moving = find(tree, movingId)
  const over = find(tree, overId)
  if (!moving || !over) return null
  if (position === 'inside') {
    const count = (over.item.children ?? []).filter(child => child.id !== movingId).length
    return { parentId: overId, index: count }
  }
  let index = over.index + (position === 'after' ? 1 : 0)
  if (moving.parentId === over.parentId && moving.index < over.index) index -= 1
  return { parentId: over.parentId, index }
}

/** Arrow keys on an item's handle: reorder among siblings, nest under the item above, or move out of the parent. */
export function keyboardTarget(tree: MenuItem[], id: string, direction: MenuDirection): MenuTarget | null {
  const at = find(tree, id)
  if (!at) return null
  switch (direction) {
    case 'up':
      return at.index > 0 ? { parentId: at.parentId, index: at.index - 1 } : null
    case 'down':
      return at.index < at.siblings.length - 1 ? { parentId: at.parentId, index: at.index + 1 } : null
    case 'right': {
      const above = at.siblings[at.index - 1]
      return above ? { parentId: above.id, index: above.children?.length ?? 0 } : null
    }
    case 'left': {
      if (!at.parentId) return null
      const parent = find(tree, at.parentId)!
      return { parentId: parent.parentId, index: parent.index + 1 }
    }
  }
}

export function addItems(tree: MenuItem[], items: MenuItem[]): MenuItem[] {
  return [...clone(tree), ...clone(items)]
}

export function removeItem(tree: MenuItem[], id: string): MenuItem[] {
  const walk = (items: MenuItem[]): MenuItem[] => items.filter(item => item.id !== id).map((item) => {
    const copy = { ...item }
    if (item.children) setChildren(copy, walk(item.children))
    return copy
  })
  return walk(tree)
}

/** Changes text, target or new tab. An empty text is removed (a page item shows the page title again). */
export function updateItem(tree: MenuItem[], id: string, patch: Partial<Omit<MenuItem, 'id' | 'children'>>): MenuItem[] {
  const copy = clone(tree)
  const at = find(copy, id)
  if (!at) return copy
  const item = at.item
  if (patch.entry !== undefined) {
    item.entry = patch.entry
    delete item.url
  }
  if (patch.url !== undefined) {
    item.url = patch.url
    delete item.entry
  }
  if (patch.title !== undefined) {
    if (patch.title.trim()) item.title = patch.title.trim()
    else delete item.title
  }
  if (patch.new_tab !== undefined) {
    if (patch.new_tab) item.new_tab = true
    else delete item.new_tab
  }
  return copy
}

/** Label in the panel: own text, else the page title, else the URL. */
export function itemLabel(item: MenuItem, pages: readonly { pageId: string, title: string }[]): { label: string, missing: boolean } {
  if (item.entry) {
    const page = pages.find(candidate => candidate.pageId === item.entry)
    if (!page) return { label: item.title || 'Pagina bestaat niet meer', missing: true }
    return { label: item.title || page.title, missing: false }
  }
  return { label: item.title || item.url || '', missing: false }
}

/**
 * Elkedai fork (`studio.elkedai.content`): site menus as Statamic navigation trees, settings in
 * content/navigation/<handle>.yaml (`title`, `max_depth`), items in content/trees/navigation/<handle>.yaml (`tree`).
 * An item is a page (`entry`: pageId; label = page title unless `title`) or a link (`url` + `title`).
 */
export interface MenuLink {
  label: string
  to: string
  newTab: boolean
  children: MenuLink[]
}

const text = (value: unknown): string => typeof value === 'string' ? value.trim() : ''

/** Items ready to render; an item whose page no longer exists is left out, with its children. */
export function resolveMenu(tree: unknown, pages: ReadonlyMap<string, { title: string, path: string }>): MenuLink[] {
  if (!Array.isArray(tree)) return []
  const out: MenuLink[] = []
  for (const raw of tree) {
    if (!raw || typeof raw !== 'object') continue
    const item = raw as Record<string, unknown>
    const entry = text(item.entry)
    const url = text(item.url)
    const title = text(item.title)
    let link: Omit<MenuLink, 'children'> | null = null
    if (entry) {
      const page = pages.get(entry)
      if (page) link = { label: title || page.title, to: page.path, newTab: item.new_tab === true }
    }
    else if (url) {
      link = { label: title || url, to: url, newTab: item.new_tab === true }
    }
    if (link) out.push({ ...link, children: resolveMenu(item.children, pages) })
  }
  return out
}

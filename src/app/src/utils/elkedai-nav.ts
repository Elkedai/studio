import type { ElkedaiNavAction, ElkedaiNavGroup, ElkedaiNavItem, TreeItem } from '../types'

/** What a nav item opens: a root folder or data file of the content tree, the Media or Users screen, or nothing (not found). */
export function resolveNavTarget(action: ElkedaiNavAction, rootItems: TreeItem[]): TreeItem | 'media' | 'users' | null {
  if (action.type === 'media') return 'media'
  if (action.type === 'users') return 'users'
  const type = action.type === 'folder' ? 'directory' : 'file'
  return rootItems.find(item => item.type === type && item.fsPath === action.name) ?? null
}

/** The first thing the nav opens, in menu order (an item before its sub-items); null when no item has an action. */
export function firstNavAction(groups: readonly ElkedaiNavGroup[]): ElkedaiNavAction | null {
  const find = (items: readonly ElkedaiNavItem[]): ElkedaiNavAction | null => {
    for (const item of items) {
      const action = item.action ?? find(item.children ?? [])
      if (action) return action
    }
    return null
  }
  for (const group of groups) {
    const action = find(group.items)
    if (action) return action
  }
  return null
}

/**
 * The nav for this user: items with `roles` only when the user's role is listed (no role, e.g. dev mode: hidden),
 * parents without an action that lost all children and groups left empty are dropped.
 */
export function visibleNav(groups: readonly ElkedaiNavGroup[], role: string | undefined): ElkedaiNavGroup[] {
  const filter = (items: readonly ElkedaiNavItem[]): ElkedaiNavItem[] => items.flatMap((item) => {
    if (item.roles && (!role || !item.roles.includes(role))) return []
    if (!item.children) return [item]
    const children = filter(item.children)
    return children.length || item.action ? [{ ...item, children }] : []
  })
  return groups
    .map(group => ({ ...group, items: filter(group.items) }))
    .filter(group => group.items.length)
}

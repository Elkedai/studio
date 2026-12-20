import type { ElkedaiNavAction, ElkedaiNavGroup, ElkedaiNavItem, TreeItem } from '../types'

/** Nav actions that open a screen of their own; the Studio route has the same name. */
export type NavScreen = 'media' | 'users' | 'account' | 'activity' | 'menu'

/**
 * What a nav item opens: a folder or data file of the content tree (nested paths like `collections/pages/nl` too),
 *  a screen of its own (Media, Gebruikers, Mijn account, Activiteit), or nothing (not found).
 */
export function resolveNavTarget(action: ElkedaiNavAction, rootItems: TreeItem[]): TreeItem | NavScreen | null {
  if (action.type !== 'folder' && action.type !== 'file') return action.type
  const type = action.type === 'folder' ? 'directory' : 'file'
  const find = (items: TreeItem[]): TreeItem | null => {
    for (const item of items) {
      if (item.type === type && item.fsPath === action.name) return item
      if (item.type === 'directory' && action.name.startsWith(`${item.fsPath}/`)) return find(item.children ?? [])
    }
    return null
  }
  return find(rootItems)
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

/** A nav item with sub-items (a "section", Statamic-style: Collecties, Taxonomieën, Globals) by its label, or null. */
export function findNavSection(groups: readonly ElkedaiNavGroup[], label: string): ElkedaiNavItem | null {
  for (const group of groups) {
    const item = group.items.find(candidate => candidate.label === label && candidate.children?.length)
    if (item) return item
  }
  return null
}

/**
 * The section whose sub-items the main nav shows (Statamic: only the current section is expanded): the one whose
 * overview is open (`overview`, its label), else the one with an active sub-item. Null when no section is current.
 */
export function openNavSection(
  groups: readonly ElkedaiNavGroup[],
  isActive: (action: ElkedaiNavAction) => boolean,
  overview?: string,
): string | null {
  if (overview && findNavSection(groups, overview)) return overview
  for (const group of groups) {
    for (const item of group.items) {
      if (item.children?.some(child => child.action && isActive(child.action))) return item.label
    }
  }
  return null
}

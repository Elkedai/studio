import type { ElkedaiNavAction, ElkedaiNavGroup, ElkedaiNavItem, TreeItem } from '../types'

/** What a nav item opens: a root folder or data file of the content tree, the Media screen, or nothing (not found). */
export function resolveNavTarget(action: ElkedaiNavAction, rootItems: TreeItem[]): TreeItem | 'media' | null {
  if (action.type === 'media') return 'media'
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

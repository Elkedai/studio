import type { ElkedaiNavAction, TreeItem } from '../types'

/** What a nav item opens: a root folder or data file of the content tree, the Media screen, or nothing (not found). */
export function resolveNavTarget(action: ElkedaiNavAction, rootItems: TreeItem[]): TreeItem | 'media' | null {
  if (action.type === 'media') return 'media'
  const type = action.type === 'folder' ? 'directory' : 'file'
  return rootItems.find(item => item.type === type && item.fsPath === action.name) ?? null
}

import type { ElkedaiNavGroup, ElkedaiNavItem, TreeItem } from '../types'

/** Display name of a folder: the label configured for its exact path (`elkedai.folderLabels`), else its name. */
export function folderLabel(item: TreeItem, folderLabels: Record<string, string> | undefined): string {
  return folderLabels?.[item.fsPath] ?? item.name
}

/** i18n key under `studio.nav` for a tree root. The media tree's root is the `public/` folder. */
export function rootNavKey(rootName: string): string {
  const name = rootName.toLowerCase()
  return name === 'public' ? 'media' : name
}

/** Content/Media tabs are shown unless the site sets `elkedai.tabs: false` (it then offers its own navigation). */
export function showStudioTabs(elkedai: { tabs?: boolean } | undefined): boolean {
  return elkedai?.tabs !== false
}

/**
 * Elkedai shell: the main-nav entry a content path belongs to, for a breadcrumb in the words of the main nav
 * (design system: "Collecties › Pagina's › Werkwijze"). The most specific folder/file action wins; `section` is the
 * label of the parent item when the entry is a sub-item. Null when no nav entry covers the path.
 */
export function navCrumbOwner(
  groups: ElkedaiNavGroup[],
  fsPath: string,
): { section?: string, item: ElkedaiNavItem & { action: { type: 'folder' | 'file', name: string } } } | null {
  let best: { section?: string, item: ElkedaiNavItem & { action: { type: 'folder' | 'file', name: string } } } | null = null
  const consider = (item: ElkedaiNavItem, section?: string) => {
    const action = item.action
    if (!action || (action.type !== 'folder' && action.type !== 'file')) return
    const covers = action.type === 'file' ? fsPath === action.name : fsPath === action.name || fsPath.startsWith(`${action.name}/`)
    if (!covers || (best && best.item.action.name.length >= action.name.length)) return
    best = { section, item: item as ElkedaiNavItem & { action: typeof action } }
  }
  for (const group of groups) {
    for (const item of group.items) {
      consider(item)
      for (const child of item.children ?? []) consider(child, item.label)
    }
  }
  return best
}

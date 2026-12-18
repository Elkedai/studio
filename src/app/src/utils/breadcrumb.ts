import type { TreeItem } from '../types'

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

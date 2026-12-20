/**
 * Elkedai fork (`studio.elkedai.content`): content checks for a site's content test (plain node, no build). Problems
 * are in Dutch: editors read them.
 */
import { collectionNames, pagesRoot, treeFile, routeFromContentPath, type SiteContentLayout } from './layout'
import { PAGE_ID_PATTERN, pageIdOf, parsePageRef, type ContentTextFile } from './page-id'
import { checkPageOrder, type PageOrder } from './page-order'

/** Pages and flat items without a valid `pageId`. */
export function findMissingPageIds(layout: SiteContentLayout, files: ContentTextFile[]): string[] {
  return files
    .filter(file => routeFromContentPath(layout, file.fsPath) !== null)
    .filter((file) => {
      const id = pageIdOf(layout, file)
      return id === null || !PAGE_ID_PATTERN.test(id)
    })
    .map(file => file.fsPath)
}

/** Page ids used by more than one page or flat item. */
export function findDuplicatePageIds(layout: SiteContentLayout, files: ContentTextFile[]): string[] {
  const seen = new Set<string>()
  const dupes = new Set<string>()
  for (const file of files) {
    const id = pageIdOf(layout, file)
    if (id === null) continue
    if (seen.has(id)) dupes.add(id)
    seen.add(id)
  }
  return [...dupes]
}

/** `/_p/<id>` references in .md/.yml files, and menu `entry:` ids, whose id belongs to no page or flat item. */
export function findDanglingPageRefs(layout: SiteContentLayout, files: ContentTextFile[]): Array<{ fsPath: string, pageId: string }> {
  const known = new Set(files.map(file => pageIdOf(layout, file)).filter((id): id is string => id !== null))
  const out: Array<{ fsPath: string, pageId: string }> = []
  for (const file of files) {
    if (!/\.(?:md|ya?ml)$/.test(file.fsPath)) continue
    for (const m of file.text.matchAll(/\/_p\/p_[a-z0-9]{10}(?![a-z0-9])/g)) {
      const parsed = parsePageRef(m[0])
      if (parsed && !known.has(parsed.pageId)) out.push({ fsPath: file.fsPath, pageId: parsed.pageId })
    }
    // Menu items (Statamic navigation trees) store the bare id: `entry: p_…`.
    if (!file.fsPath.startsWith('trees/navigation/')) continue
    for (const m of file.text.matchAll(/^\s*entry:\s*["']?(p_[a-z0-9]{10})["']?\s*$/gm)) {
      if (!known.has(m[1]!)) out.push({ fsPath: file.fsPath, pageId: m[1]! })
    }
  }
  return out
}

/** Order file of every collection against its pages: one entry per collection, `problems` empty when it matches. */
export function checkTrees(layout: SiteContentLayout, fsPaths: readonly string[], readTree: (file: string) => unknown): Array<{ file: string, problems: string[] }> {
  return collectionNames(layout).map((name) => {
    const file = treeFile(layout, name)
    const tree = (readTree(file) as { tree?: unknown } | null | undefined)?.tree
    if (!Array.isArray(tree)) return { file, problems: ['tree moet een lijst zijn'] }
    return { file, problems: checkPageOrder(tree as PageOrder, fsPaths, pagesRoot(layout, name)) }
  })
}

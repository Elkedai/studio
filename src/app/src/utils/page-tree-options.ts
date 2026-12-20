/** Elkedai fork: page tree options from `studio.elkedai.pageTree`, shared by the tree and the editor's rename form. */
import type { ElkedaiOptions } from '../types/elkedai'
import type { PageTreeOptions } from './page-tree-view'

/** Options of the tree at `root`: the pages root or one of `pageTree.collections` (a flat list). */
export function pageTreeOptionsFor(meta: ElkedaiOptions | undefined, root: string): PageTreeOptions {
  const options = meta?.pageTree
  const collection = options?.collections?.find(c => c.root === root)
  return collection
    ? {
        // A flat collection: no nesting, no locked pages; its own URL prefix and order file.
        lockedPages: [],
        reservedSlugs: [],
        redirectsFile: options?.redirectsFile ?? 'redirects.yml',
        pageIds: Boolean(meta?.pageIds),
        root: collection.root,
        orderFile: collection.orderFile,
        base: collection.base,
        flat: true,
      }
    : {
        lockedPages: options?.lockedPages ?? ['index'],
        reservedSlugs: options?.reservedSlugs ?? [],
        redirectsFile: options?.redirectsFile ?? 'redirects.yml',
        pageIds: Boolean(meta?.pageIds),
        root: options?.root ?? 'pages',
        orderFile: options?.orderFile,
      }
}

/** Tree root (pages root or a pageTree.collections root) that holds this file, or null (e.g. faq). */
export function pageTreeRootOf(meta: ElkedaiOptions | undefined, fsPath: string): string | null {
  const options = meta?.pageTree
  if (!options) return null
  const roots = [...(options.collections ?? []).map(c => c.root), options.root ?? 'pages']
  return roots.find(root => fsPath.startsWith(`${root}/`)) ?? null
}

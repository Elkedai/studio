/**
 * Elkedai fork: headless page renames/moves, shared by the page tree (page-tree-view.ts) and the editor's slug
 * form. Loads the tree from Studio, applies a MovePlan (renames with rollback, order file, redirects) and waits
 * until Studio's tree shows the result. No DOM: callers show errors, focus and announcements.
 */
import {
  buildPageTree, findProblems, mergeRedirects, planRenameSlug,
  type MovePlan, type PageFile, type PageNode, type PageOrder, type Redirect, type TreeLayout,
} from './page-tree'
import type { TreeItem } from '../types'
import type { PageTreeOptions, PageTreeStudio } from './page-tree-view'

export interface LoadedPageTree { tree: PageNode[], layout: TreeLayout, problems: string[] }

export type ApplyResult = { ok: true, newId: string, newFsPath?: string, warnings: string[] } | { ok: false, error: string }

export function pageFiles(items: TreeItem[]): string[] {
  return items.flatMap(item => item.type === 'directory'
    ? pageFiles(item.children ?? [])
    : item.fsPath.endsWith('.md') ? [item.fsPath] : [])
}

export function findNode(nodes: PageNode[], id: string): PageNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node
    const found = findNode(node.children, id)
    if (found) return found
  }
}

export function findNodeByFsPath(nodes: PageNode[], fsPath: string): PageNode | undefined {
  for (const node of nodes) {
    if (node.fsPath === fsPath) return node
    const found = findNodeByFsPath(node.children, fsPath)
    if (found) return found
  }
}

function allRoutes(nodes: PageNode[]): string[] {
  return nodes.flatMap(n => [n.route, ...allRoutes(n.children)])
}

/** Tree item at `fsPath` (folders are nested: `collections` → `collections/pages` → …). */
function findItem(items: TreeItem[], fsPath: string): TreeItem | undefined {
  for (const item of items) {
    if (item.fsPath === fsPath) return item
    if (item.type === 'directory' && fsPath.startsWith(`${item.fsPath}/`)) return findItem(item.children ?? [], fsPath)
  }
}

const errorText = (cause: unknown) => cause instanceof Error ? cause.message : String(cause)

export async function loadPageTree(studio: PageTreeStudio, { lockedPages, root = 'pages', orderFile, base = '', flat = false }: PageTreeOptions): Promise<LoadedPageTree> {
  const pagesDir = findItem(studio.root(), root)
  const fsPaths = pageFiles(pagesDir?.children ?? [])
  let layout: TreeLayout = { root, order: orderFile ? [] : null, base, flat }
  if (orderFile) {
    const data = await studio.getData(orderFile)
    layout = { root, order: Array.isArray(data?.tree) ? data.tree as PageOrder : [], base, flat }
  }
  const files: PageFile[] = await Promise.all(fsPaths.map(async (fsPath) => {
    const data = await studio.getData(fsPath)
    return { fsPath, title: typeof data?.title === 'string' ? data.title : undefined }
  }))
  return { tree: buildPageTree(files, lockedPages, layout), layout, problems: findProblems(files, layout) }
}

/** Renames one by one with rollback, then order file, then redirects; waits (≤3 s) until studio.root() shows the new files. */
export async function applyMovePlan(studio: PageTreeStudio, { redirectsFile, orderFile }: PageTreeOptions, loaded: LoadedPageTree,
  plan: Extract<MovePlan, { ok: true }>, id: string, verb: string): Promise<ApplyResult> {
  const applied: typeof plan.renames = []
  try {
    for (const rename of plan.renames) {
      await studio.rename([rename])
      applied.push(rename)
    }
  }
  catch (cause) {
    // Roll back what was applied, newest first; never draft.revert (it would drop unpublished edits).
    const stuck: string[] = []
    for (const rename of applied.reverse()) {
      await studio.rename([{ fsPath: rename.newFsPath, newFsPath: rename.fsPath }]).catch(() => stuck.push(rename.newFsPath))
    }
    const message = errorText(cause)
    return {
      ok: false,
      error: stuck.length
        ? `${verb} mislukt: ${message}. Terugzetten lukte niet voor ${stuck.join(', ')}: controleer deze bestanden.`
        : `${verb} mislukt: ${message}. Er is niets veranderd.`,
    }
  }

  const warnings: string[] = []
  if (plan.order && orderFile) {
    const order = plan.order
    try {
      await studio.updateData(orderFile, data => ({ ...data, tree: order }))
    }
    catch (cause) {
      warnings.push(`${verb}: de paginavolgorde is niet opgeslagen: ${errorText(cause)}.`)
    }
  }

  if (plan.redirects.length) {
    const changed = new Map(plan.redirects.map(r => [r.from, r.to]))
    const liveRoutes = allRoutes(loaded.tree).map(route => changed.get(route) ?? route)
    try {
      await studio.updateData(redirectsFile, (data) => {
        const existing = Array.isArray(data.redirects) ? data.redirects as Redirect[] : []
        return { ...data, redirects: mergeRedirects(existing, plan.redirects, liveRoutes) }
      })
    }
    catch (cause) {
      warnings.push(`Gelukt, maar de doorverwijzing is niet opgeslagen: ${errorText(cause)}. Voeg hem toe onder Doorverwijzingen.`)
    }
  }

  // Wait until Studio's tree shows the renamed files.
  const node = findNode(loaded.tree, id)!
  const newId = plan.redirects.find(r => r.from === node.route)?.to ?? id
  const settled = () => {
    const files = pageFiles(studio.root())
    return plan.renames.every(r => files.includes(r.newFsPath))
  }
  const start = performance.now()
  while (!settled() && performance.now() - start < 3000) {
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  const newFsPath = plan.renames.find(r => r.fsPath === node.fsPath)?.newFsPath
  return { ok: true, newId, newFsPath, warnings }
}

/** For the editor tab: plan + apply a slug change of the page at fsPath. */
export async function renamePageSlug(
  studio: PageTreeStudio, options: PageTreeOptions, fsPath: string, input: string,
): Promise<ApplyResult | { ok: true, unchanged: true }> {
  const loaded = await loadPageTree(studio, options)
  const node = findNodeByFsPath(loaded.tree, fsPath)
  if (!node) return { ok: false, error: 'Pagina niet gevonden.' }
  if (loaded.problems.length) return { ok: false, error: 'Wijzigen kan pas als de meldingen in de paginaboom zijn opgelost.' }
  const plan = planRenameSlug(loaded.tree, node.id, input, options.reservedSlugs ?? [], loaded.layout)
  if (!plan.ok) return { ok: false, error: plan.reason }
  if (!plan.renames.length) return { ok: true, unchanged: true }
  return applyMovePlan(studio, options, loaded, plan, node.id, 'Adres wijzigen')
}

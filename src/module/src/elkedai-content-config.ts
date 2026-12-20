import type { ElkedaiOptions } from './module'
import { collectionNames, collectionBase, pagesRoot, treeFile } from './runtime/content/shared/layout'

const noSlash = (dir: string) => dir.replace(/\/$/, '')

/**
 * Elkedai fork (`studio.elkedai.content`): the Studio options that follow from the site's content layout (page tree,
 * page ids, folder labels). A key the site sets itself wins; folder labels are merged. Returns a new object.
 */
export function deriveContentOptions(elkedai: ElkedaiOptions, route: string): ElkedaiOptions {
  const layout = elkedai.content
  if (!layout) return elkedai

  const [, ...rest] = collectionNames(layout)
  const project = elkedai.pageTree ?? {}
  const routeSlug = route.split('/').filter(Boolean)[0]
  const reserved = [...(project.reservedSlugs ?? [])]
  for (const slug of ['_p', routeSlug]) if (slug && !reserved.includes(slug)) reserved.push(slug)

  const derivedLabels: Record<string, string> = {
    'collections': 'Collecties',
    'collections/pages': layout.collections.find(c => c.name === 'pages')!.label,
    'trees': 'Volgorde',
    'navigation': 'Navigatie',
  }
  for (const c of layout.collections) derivedLabels[noSlash(pagesRoot(layout, c.name))] = c.label

  return {
    ...elkedai,
    // A plain copy: the layout is frozen, and Nuxt applies env overrides to runtime config in place.
    content: JSON.parse(JSON.stringify(layout)),
    pageIds: elkedai.pageIds ?? true,
    pageTree: {
      ...project,
      root: project.root ?? noSlash(pagesRoot(layout)),
      orderFile: project.orderFile ?? treeFile(layout),
      collections: project.collections ?? rest.map(name => ({ root: noSlash(pagesRoot(layout, name)), orderFile: treeFile(layout, name), base: collectionBase(name) })),
      redirectsFile: project.redirectsFile ?? 'redirects.yml',
      reservedSlugs: reserved,
    },
    folderLabels: { ...derivedLabels, ...elkedai.folderLabels },
  }
}

/** `elkedai.content` reads and defines Nuxt Content collections: fail at startup without the module. */
export function assertContentModule(hasContent: boolean): void {
  if (!hasContent) throw new Error('[nuxt-studio] `elkedai.content` needs the @nuxt/content module.')
}

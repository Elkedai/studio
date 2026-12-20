import { collectionNames, type SiteContentLayout } from '../shared/layout'
import { PAGE_ID_PATTERN } from '../shared/page-id'

/** Collections that hold pages with a `pageId`: the page collections, then the flat sections. */
export function contentCollections(layout: SiteContentLayout): string[] {
  return [...collectionNames(layout), ...layout.flat.map(f => f.collection)]
}

/** Path of the first collection that knows the item, or null. */
export async function firstPath(names: readonly string[], find: (name: string) => Promise<string | null>): Promise<string | null> {
  for (const name of names) {
    const path = await find(name)
    if (path) return path
  }
  return null
}

/** Answer for /_p/<pageId>: 302 to the page's current path (query kept), or 404. */
export async function pageRefTarget(id: string, search: string, find: (id: string) => Promise<string | null>): Promise<{ status: 302, location: string } | { status: 404 }> {
  if (!PAGE_ID_PATTERN.test(id)) return { status: 404 }
  const path = await find(id)
  return path ? { status: 302, location: `${path}${search}` } : { status: 404 }
}

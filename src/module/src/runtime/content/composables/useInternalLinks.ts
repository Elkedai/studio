import type { Collections } from '@nuxt/content'
// @ts-expect-error queryCollection is not defined in .nuxt/imports.d.ts (same as host.ts)
import { queryCollection, useAsyncData } from '#imports'
import { parsePageRef, resolveLink } from '../shared/page-id'
import { contentCollections } from '../server/redirect'
import { useContentLayout } from './layout'

const warned = new Set<string>()

/** Resolves stored `/_p/<pageId>` links to current page paths. One fetch, shared by all callers. */
export async function useInternalLinks(): Promise<{ resolve: (to: string) => string }> {
  const names = contentCollections(useContentLayout())
  const { data } = await useAsyncData('studio-internal-links', async () => {
    const rows = (await Promise.all(names.map(name =>
      queryCollection(name as keyof Collections).select('pageId' as never, 'path' as never).all() as Promise<Array<{ pageId?: string, path: string }>>,
    ))).flat()
    const paths: Record<string, string> = {}
    for (const row of rows) {
      if (row.pageId) paths[row.pageId] = row.path
    }
    return paths
  })

  const map = new Map(Object.entries(data.value ?? {}))

  function resolve(to: string): string {
    if (!to) return to
    const resolved = resolveLink(to, map)
    if (import.meta.dev && resolved === to) {
      const ref = parsePageRef(to)
      if (ref && !warned.has(ref.pageId)) {
        warned.add(ref.pageId)
        console.warn(`[internal-links] unknown page id ${ref.pageId}`)
      }
    }
    return resolved
  }

  return { resolve }
}

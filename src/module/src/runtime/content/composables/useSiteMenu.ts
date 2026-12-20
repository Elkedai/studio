import type { ComputedRef } from 'vue'
import type { Collections } from '@nuxt/content'
// @ts-expect-error queryCollection is not defined in .nuxt/imports.d.ts (same as host.ts)
import { computed, queryCollection, useAsyncData } from '#imports'
import { type MenuLink, resolveMenu } from '../shared/menus'
import { contentCollections } from '../server/redirect'
import { useContentLayout } from './layout'

/**
 * A site menu (Statamic navigation tree, content/trees/navigation/<handle>.yaml), resolved to labels and paths: page
 * items follow the page's current title and path. One fetch for all menus, shared by header and footer.
 */
export async function useSiteMenu(handle: string): Promise<ComputedRef<MenuLink[]>> {
  const names = contentCollections(useContentLayout())
  const { data } = await useAsyncData('studio-site-menus', async () => {
    const [trees, ...pageRows] = await Promise.all([
      queryCollection('navigationTrees' as keyof Collections).all() as Promise<Array<{ stem: string, tree?: unknown }>>,
      ...names.map(name => queryCollection(name as keyof Collections).select('pageId' as never, 'title' as never, 'path' as never).all() as Promise<Array<{ pageId?: string, title: string, path: string }>>),
    ])
    const pages = new Map<string, { title: string, path: string }>()
    for (const row of pageRows.flat()) {
      if (row.pageId) pages.set(row.pageId, { title: row.title, path: row.path })
    }
    const menus: Record<string, MenuLink[]> = {}
    for (const tree of trees) menus[tree.stem.split('/').pop()!] = resolveMenu(tree.tree, pages)
    return menus
  })
  return computed(() => data.value?.[handle] ?? [])
}

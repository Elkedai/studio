/**
 * Elkedai fork (`studio.elkedai.content`): collection helpers for a site's content.config.ts.
 *
 * Imports nothing from @nuxt/content or zod: the site passes its own `defineCollection` and `z`. A linked or
 * installed fork may carry its own copy of both, and a schema from another instance misses `.editor()` or is
 * rejected by Nuxt Content's loader.
 *
 *   import { defineCollection, z } from '@nuxt/content'
 *   import { contentHelpers } from 'nuxt-studio/content'
 *   const { pageCollections, structureCollections } = contentHelpers({ defineCollection, z })
 */
import { collectionBase, collectionNames, pagesRoot, type SiteContentLayout } from './layout'
import { PAGE_ID_PATTERN } from './page-id'

/** Editor input of the Studio page picker (`studio.elkedai.pageIds`); @nuxt/content's EditorOptions does not list it. */
export const LINK_INPUT = 'link'

/* eslint-disable @typescript-eslint/no-explicit-any -- the site's zod and Nuxt Content types are not known here */
type AnySchema = any
interface ObjectSchema { extend: (shape: Record<string, AnySchema>) => AnySchema }

export interface ContentLibs<C> {
  defineCollection: (config: any) => C
  z: any
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export function contentHelpers<C>({ defineCollection, z }: ContentLibs<C>) {
  /** Fixed id of a page or flat item; internal links point at /_p/<pageId>. Written by Studio, hidden in the form. */
  const pageId = z.string().regex(PAGE_ID_PATTERN).optional().editor({ hidden: true })

  /** A link field with the Studio page picker (stores `/_p/<pageId>` for pages, a URL otherwise). */
  const pageLink = (label: string, description = 'Kies een pagina') =>
    z.string().editor({ label, input: LINK_INPUT, description })

  /** One page collection per layout collection: content/collections/<name>/<locale>/, `schema` plus `pageId`. */
  function pageCollections(layout: SiteContentLayout, schema: ObjectSchema | ((name: string) => ObjectSchema)): Record<string, C> {
    return Object.fromEntries(collectionNames(layout).map(name => [name, defineCollection({
      type: 'page',
      source: { include: `${pagesRoot(layout, name)}**/*.md`, prefix: collectionBase(name) },
      // zod3 `extend` spreads `_def`, so root `.editor({ tabs, fieldTabs })` survives; `.editor()` assigns a new object per schema.
      schema: (typeof schema === 'function' ? schema(name) : schema).extend({ pageId }),
    })]))
  }

  /** Order trees, menus and redirects at their fixed paths; collection names are fixed too (runtime code reads them). */
  function structureCollections(_layout: SiteContentLayout): { trees: C, navigations: C, navigationTrees: C, redirects: C } {
    return {
      // Order per collection and language, Statamic-style: trees/collections/<locale>/<collection>.yaml, by slug.
      trees: defineCollection({
        type: 'data',
        source: 'trees/collections/*/*.yaml',
        schema: z.object({ tree: z.array(z.any()).default([]) }),
      }),
      // Menus as Statamic navigation trees: settings in navigation/<handle>.yaml, items in trees/navigation/<handle>.yaml.
      navigations: defineCollection({
        type: 'data',
        source: 'navigation/*.yaml',
        schema: z.object({ title: z.string(), max_depth: z.number().int().min(1).default(2) }),
      }),
      navigationTrees: defineCollection({
        type: 'data',
        source: 'trees/navigation/*.yaml',
        schema: z.object({ tree: z.array(z.any()).default([]) }),
      }),
      // Old URL → new URL (301), added by the Studio page tree when a page moves; only used when no page exists there.
      redirects: defineCollection({
        type: 'data',
        source: 'redirects.yml',
        schema: z.object({
          redirects: z.array(z.object({
            from: z.string().editor({ label: 'Oude URL', description: 'Bijvoorbeeld /oude-pagina' }),
            to: z.string().editor({ label: 'Nieuwe URL', description: 'Bijvoorbeeld /nieuwe-pagina' }),
          }).editor({ label: 'Doorverwijzing' })).default([]).editor({ label: 'Doorverwijzingen' }),
        }),
      }),
    }
  }

  return { pageId, pageLink, pageCollections, structureCollections }
}

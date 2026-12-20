import type { H3Event } from 'h3'
import { queryCollection } from '@nuxt/content/server'
import type { Collections } from '@nuxt/content'
import { useRuntimeConfig } from '#imports'
import type { SiteContentLayout } from '../shared/layout'
import { contentCollections } from './redirect'

/** The site's content layout (`studio.elkedai.content`), from public runtime config. */
export function serverContentLayout(event: H3Event): SiteContentLayout {
  const studio = useRuntimeConfig(event).public.studio as { elkedai?: { content?: SiteContentLayout } }
  const layout = studio.elkedai?.content
  if (!layout) throw new Error('[nuxt-studio] `studio.elkedai.content` is not set.')
  return layout
}

/** Every page and flat item of the layout with the given fields, each tagged with its collection (e.g. for a sitemap). */
export async function studioQueryContentPages<T extends object = Record<string, unknown>>(event: H3Event, fields: string[]): Promise<Array<T & { collection: string }>> {
  const names = contentCollections(serverContentLayout(event))
  const lists = await Promise.all(names.map(async (name) => {
    const rows = await queryCollection(event, name as keyof Collections).select(...(fields as never[])).all() as Array<Record<string, unknown>>
    return rows.map(row => ({ ...row, collection: name }) as T & { collection: string })
  }))
  return lists.flat()
}

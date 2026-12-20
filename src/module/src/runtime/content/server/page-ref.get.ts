import { eventHandler, getRequestURL, getRouterParam, sendRedirect, setHeader } from 'h3'
import { queryCollection } from '@nuxt/content/server'
import type { Collections } from '@nuxt/content'
import { createError } from '#imports'
import { contentCollections, firstPath, pageRefTarget } from './redirect'
import { serverContentLayout } from './utils'

/** Fallback for internal links that were not rendered with the page's current URL: /_p/<pageId> → 302. */
export default eventHandler(async (event) => {
  const names = contentCollections(serverContentLayout(event))
  const target = await pageRefTarget(getRouterParam(event, 'id') ?? '', getRequestURL(event).search, id =>
    firstPath(names, async (name) => {
      const row = await queryCollection(event, name as keyof Collections).where('pageId', '=', id).select('path' as never).first() as { path?: string } | null
      return row?.path ?? null
    }))
  if (target.status === 404) throw createError({ statusCode: 404, statusMessage: 'Pagina niet gevonden' })

  // The #fragment never reaches the server: the browser keeps it across the redirect.
  setHeader(event, 'cache-control', 'no-cache')
  return sendRedirect(event, target.location, 302)
})

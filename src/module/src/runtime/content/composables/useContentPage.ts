import type { Ref } from 'vue'
import type { Collections } from '@nuxt/content'
// @ts-expect-error queryCollection is not defined in .nuxt/imports.d.ts (same as host.ts)
import { createError, navigateTo, queryCollection, useAsyncData, useNuxtApp, useRoute } from '#imports'
import { collectionForPath } from '../shared/layout'
import { useContentLayout } from './layout'

/**
 * The page at the current URL, for a catch-all page: `/diensten/video` from the diensten collection, `/diensten` and
 * `/werkwijze` from pages. No page: a moved page's 301 from content/redirects.yml (a live page always wins), else 404.
 */
export async function useContentPage<T = Record<string, any>>(): Promise<{ page: Ref<T | null> }> { // eslint-disable-line @typescript-eslint/no-explicit-any
  // Before any await: a composable loses the Nuxt context after it (NUXT_E1001); later calls run inside it again.
  const nuxtApp = useNuxtApp()
  const route = useRoute()
  const layout = useContentLayout()
  const { data: page } = await useAsyncData(`page-${route.path}`, () =>
    queryCollection(collectionForPath(layout, route.path) as keyof Collections).path(route.path).first() as Promise<Record<string, any> | null>) // eslint-disable-line @typescript-eslint/no-explicit-any

  if (!page.value) {
    const { data: redirect } = await nuxtApp.runWithContext(() => useAsyncData(`redirect-${route.path}`, async () => {
      const file = await queryCollection('redirects' as keyof Collections).first() as { redirects?: Array<{ from: string, to: string }> } | null
      return file?.redirects?.find(r => r.from === route.path) ?? null
    }))
    if (redirect.value) {
      const to = redirect.value.to
      await nuxtApp.runWithContext(() => navigateTo(to, { redirectCode: 301 }))
    }
    else {
      throw createError({ statusCode: 404, statusMessage: 'Pagina niet gevonden', fatal: true })
    }
  }

  return { page: page as Ref<T | null> }
}

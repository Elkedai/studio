import { useRuntimeConfig } from '#imports'
import type { SiteContentLayout } from '../shared/layout'

/** The site's content layout (`studio.elkedai.content`), from public runtime config. */
export function useContentLayout(): SiteContentLayout {
  const studio = useRuntimeConfig().public.studio as { elkedai?: { content?: SiteContentLayout } }
  const layout = studio.elkedai?.content
  if (!layout) throw new Error('[nuxt-studio] `studio.elkedai.content` is not set.')
  return layout
}

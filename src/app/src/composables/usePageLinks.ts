import { onScopeDispose, ref } from 'vue'
import type { DatabaseItem } from '../types'
import { createSharedComposable } from './createSharedComposable'
import { useHooks } from './useHooks'
import { useStudio } from './useStudio'
import { pageOptionsFrom } from '../utils/page-links'
import type { PageOption } from '../utils/page-links'

/** Elkedai fork: pages and posts with a `pageId` (drafts included), for the `link` input. */
export const usePageLinks = createSharedComposable(() => {
  const { host, documentTree } = useStudio()
  const pages = ref<PageOption[]>([])
  // Only the latest refresh may write: an older one resolving late is dropped.
  let sequence = 0

  async function refresh() {
    const run = ++sequence
    const dbItems = await host.document.db.list() as DatabaseItem[]
    if (run !== sequence) return
    pages.value = pageOptionsFrom(dbItems, documentTree.draft.list.value, fsPath => host.collection.getByFsPath(fsPath)?.name)
  }

  function refreshInBackground() {
    refresh().catch(error => console.error('[usePageLinks] could not list pages', error))
  }

  // Fire and forget: a draft save must neither wait for nor fail on this list.
  const unhook = useHooks().hook('studio:draft:document:updated', () => {
    refreshInBackground()
  })
  onScopeDispose(unhook)
  refreshInBackground()

  return { pages, refresh }
})

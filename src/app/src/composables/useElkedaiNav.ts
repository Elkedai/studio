import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useStudio } from './useStudio'
import { useStudioState } from './useStudioState'
import { StudioFeature, type ElkedaiNavAction } from '../types'
import { firstNavAction, resolveNavTarget, visibleNav } from '../utils/elkedai-nav'

/** Set when "Content ›" on Media leads back: the nav then focuses its first item (keyboard users keep their place). */
const focusRequested = ref(false)

export function useElkedaiNav() {
  const { host, documentTree, mediaTree } = useStudio()
  const router = useRouter()
  const { setLocation } = useStudioState()

  // Items with `roles` only for users with that role (set by the site's login; page reload on login).
  const groups = visibleNav(host.meta.elkedai?.nav ?? [], host.user.get()?.role)

  async function open(action: ElkedaiNavAction) {
    const target = resolveNavTarget(action, documentTree.root.value)
    if (action.type === 'menu') {
      await router.push({ name: 'menu', params: { name: action.name } })
      return
    }
    if (target === 'users' || target === 'account' || target === 'activity') {
      await router.push({ name: target })
      return
    }
    if (target === 'media') {
      await router.push({ name: StudioFeature.Media })
      setLocation(StudioFeature.Media, mediaTree.rootItem.value.fsPath)
      await mediaTree.select(mediaTree.rootItem.value)
      return
    }
    if (!target) {
      console.warn('[studio] nav target not found:', action)
      return
    }
    // From Media (main nav of the Elkedai shell): switch back to Content first.
    if (router.currentRoute.value.name !== StudioFeature.Content) {
      await router.push({ name: StudioFeature.Content })
      setLocation(StudioFeature.Content, target.fsPath)
    }
    await documentTree.select(target)
  }

  /** Statamic-style section overview (Collecties, Taxonomieën, Globals): the list of its sub-items. */
  async function openSection(label: string) {
    await router.push({ name: 'section', params: { label } })
  }

  /** Back to the Content start screen (the nav), from anywhere. */
  async function backToStart() {
    focusRequested.value = true
    await router.push({ name: StudioFeature.Content })
    setLocation(StudioFeature.Content, documentTree.rootItem.value.fsPath)
    await documentTree.select(documentTree.rootItem.value)
  }

  /** Elkedai shell: the Content root has nothing of its own to show, so open the menu's first item instead. */
  async function openFirst() {
    const action = firstNavAction(groups)
    if (action) await open(action)
  }

  return { groups, open, openSection, openFirst, backToStart, focusRequested }
}
